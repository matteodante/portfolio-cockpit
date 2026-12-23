// node shoot.mjs still <shot> <t...>   → one picture per time, on out/<shot>.jpg
// node shoot.mjs clip <shot> <from> <to> [--sub 4] [--slow 1]   → out/clips/<shot>.mp4, 1080p60 with averaged motion blur
import fs from 'node:fs'
import path from 'node:path'
import { encoder, enter, here, open, out, sheet } from './lib.mjs'
const [mode, name, ...rest] = process.argv.slice(2)
const flag = (k, d) => {
  const i = rest.indexOf(`--${k}`)
  return i < 0 ? d : rest[i + 1]
}
const nums = rest
  .slice(
    0,
    rest.findIndex((x) => x.startsWith('--')) < 0
      ? undefined
      : rest.findIndex((x) => x.startsWith('--'))
  )
  .map(Number)
const scale = Number(flag('scale', 1)),
  width = Number(flag('width', 1920)),
  height = Number(flag('height', 1080))
const { browser, page, shot } = await open({ width, height, scale })
try {
  await enter(page, true)
  await page.evaluate(() => window.__clock.freeze())
  await page.addScriptTag({
    content: fs.readFileSync(path.join(here, 'page.js'), 'utf8'),
  })
  await page.addScriptTag({
    content: fs.readFileSync(path.join(here, 'shots.js'), 'utf8'),
  })
  await page.addScriptTag({
    content: fs.readFileSync(path.join(here, 'arcs.js'), 'utf8'),
  })
  // The suit leaves its title pose while flying the ship: let that finish, then put the planets back.
  await page.evaluate(async () => {
    const f = window.__film,
      w = f.world().planets.planets,
      phases = w.map((x) => x.orbit.phase),
      p = f.player()
    for (let i = 0; i < 130; i++) {
      p.aboard = true
      p.position.set(0, 0, -114)
      p.velocity.set(0, 0, 0)
      window.__clock.step(50)
      if (i % 10 === 0) await window.__clock.settle()
    }
    w.forEach((x, i) => {
      x.orbit.phase = phases[i]
    })
    f.world().planets.update(0)
  })
  await page.evaluate(
    ({ name, detail }) => {
      const f = window.__film
      f.quality({
        preset: 'high',
        gasSamples: detail,
        gasDetail: 2,
        maxPixels: 2e7,
        dprMax: 4,
        dprMin: 1,
      })
      f.start(name)
    },
    { name, detail: Number(flag('gas', 33)) }
  )
  const pre = await page.evaluate(() => window.__film.shot.keys ?? [])
  for (const k of pre) await page.keyboard.down(k)
  const step = (dt, lens = [0, 0]) =>
    page.evaluate(
      ([dt, x, y]) => {
        window.__film.lens = { x, y }
        return window.__film.step(dt)
      },
      [dt, ...lens]
    )
  let t = 0
  const go = async (to, dt) => {
    const n = Math.max(0, Math.round((to - t) / dt))
    for (let i = 0; i < n; i++) await step(dt)
    t += n * dt
  }
  if (mode === 'still') {
    const files = []
    for (const x of nums) {
      await go(x, 1 / 60)
      const file = out('stills', `${name}-${String(x).padStart(5, '0')}.jpg`)
      fs.writeFileSync(file, await shot())
      files.push(file)
    }
    sheet(files, out(`${name}.jpg`), Number(flag('columns', 3)), 640)
  } else {
    const sub = Number(flag('sub', 4)),
      [from, to] = nums,
      dt = 1 / 60 / sub
    if (from === 0)
      for (let i = 0; i < 2; i++) {
        await step(1e-7)
        await shot()
      } // else the first picture still holds the camera of before
    await go(from, 1 / 60)
    // The shutter is open for half of the frame; each of its `sub` moments looks through another point of the lens. The mean is taken in linear light.
    const e = encoder(out('clips', `${flag('name', name)}.mp4`), {
      fps: 60,
      inFps: 60 * sub,
      filter:
        sub > 1
          ? `format=gbrp16le,lutrgb=r='pow(val/maxval,2.2)*maxval':g='pow(val/maxval,2.2)*maxval':b='pow(val/maxval,2.2)*maxval',tmix=frames=${sub},select='not(mod(n+1\\,${sub}))',setpts=N/60/TB,lutrgb=r='pow(val/maxval,0.4545454)*maxval':g='pow(val/maxval,0.4545454)*maxval':b='pow(val/maxval,0.4545454)*maxval'`
          : '',
    })
    const start = Date.now(),
      n = Math.round((to - from) * 60 * sub),
      open_ = 0.5 / 60 / sub,
      shut = 0.5 / 60 + open_
    const eye = Array.from({ length: sub }, (_, i) => {
      const r = Math.sqrt((i + 0.5) / sub),
        a = i * 2.399963
      return [r * Math.cos(a), r * Math.sin(a)]
    })
    for (let i = 0; i < n; i++) {
      const k = i % sub
      await step(k === 0 ? shut : open_, eye[(k * 7) % sub])
      await e.write(await shot())
    }
    await e.end()
    console.log(
      name,
      `${n / sub} frames in ${Math.round((Date.now() - start) / 1000)} s`
    )
  }
} finally {
  await browser.close()
}
