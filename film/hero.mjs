// One take: the drift, the turn around him, the opening of the site, his start.   node hero.mjs <from beat> <to beat> [--sub 8] [--scale 1] [--w 1920 --h 1080] [--still f,f,f]
import fs from 'node:fs'
import path from 'node:path'
import { encoder, enter, here, open, out, sheet } from './lib.mjs'
const [A, Z, ...rest] = process.argv.slice(2)
const flag = (k, d) => {
  const i = rest.indexOf(`--${k}`)
  return i < 0 ? d : rest[i + 1]
}
const B = (n) => Math.round((n * 3600) / 132),
  DRIFT = B(42)
const [LEAD, TAIL] = [Number(flag('lead', 0)), Number(flag('tail', 0))]
const from = B(+A) - LEAD,
  to = B(+Z) - TAIL
const sub = +flag('sub', 8),
  scale = +flag('scale', 1),
  width = +flag('w', 1920),
  height = +flag('h', 1080)
const game = true,
  HAND = B(48.5),
  stills = flag('still', '').split(',').filter(Boolean).map(Number)
const name = `${height > width ? 'tall-' : ''}hero`
const { browser, page, shot } = await open({
  width,
  height,
  scale,
  url: game ? '/en?quality=high' : '/en',
})
const run = (f, a) => page.evaluate(f, a)
const css =
  '.home-assistant,.analytics-controls,.landing-section-trigger,.cockpit-hud,[data-sonner-toaster]{display:none!important}html{scroll-behavior:auto!important}*{cursor:none!important}'
try {
  await enter(page, false)
  await page.addStyleTag({ content: css })
  await page.waitForTimeout(500)
  let t = (42 * 60) / 132
  {
    await page.click('.play-hero-cta')
    await page.waitForSelector('.cockpit-hud', {
      state: 'attached',
      timeout: 90_000,
    })
    await run(() => window.__clock.freeze())
    for (const s of ['page.js', 'shots.js', 'join.js'])
      await page.addScriptTag({
        content: fs.readFileSync(path.join(here, s), 'utf8'),
      })
    await run(async () => {
      const f = window.__film,
        p = f.player()
      f.spawn = p.position.clone()
      // the site's own launch has to end before the film takes the pose over
      const w = f.world().planets.planets,
        phases = w.map((x) => x.orbit.phase)
      for (let i = 0; i < 130; i++) {
        p.position.set(0, 0, -114)
        p.velocity.set(0, 0, 0)
        window.__clock.step(50)
        if (i % 10 === 0) await window.__clock.settle()
      }
      w.forEach((x, i) => {
        x.orbit.phase = phases[i]
      })
      f.quality({
        preset: 'high',
        gasSamples: 33,
        gasDetail: 2,
        maxPixels: 2e7,
        dprMax: 4,
        dprMin: 1,
      })
      f.start('join')
      for (let i = 0; i < 40; i++) {
        await f.step(1 / 30)
        f.film = 0
      } // the push has made him tumble
    })
  }
  await run((tall) => {
    const f = window.__film,
      css = document.createElement('style'),
      box = document.createElement('div')
    css.textContent = `@font-face{font-family:FilmTitle;src:url(/fonts/social-unbounded-900.ttf)}@font-face{font-family:FilmText;src:url(/fonts/social-space-grotesk-500.ttf)}
      #film{position:fixed;inset:0;z-index:99999;pointer-events:none;color:#f2ede3;font:900 ${tall ? 122 : 138}px/1.08 FilmTitle}
      #film .shade{position:absolute;inset:0;background:linear-gradient(90deg,#05060ab8,#05060a50 36%,transparent 62%)}
      #film .copy{position:absolute;left:${tall ? 76 : 96}px;${tall ? 'bottom:110px' : 'top:50%;transform:translateY(-50%)'}}
      #film .copy>*{display:block;width:max-content;transform-origin:0 50%}
      #film .line{color:#05060a;-webkit-text-stroke:5px #f2ede3;paint-order:stroke fill}
      #film i{font-style:normal;color:#ff6b35}
      #film .role{font:500 40px/1.3 FilmText;margin-top:26px}
      #film .play{font:500 40px/1 FilmText;margin-top:38px;background:#ff6b35;color:#05060a;padding:28px 52px;border-radius:4px}`
    document.head.append(css)
    box.id = 'film'
    box.innerHTML =
      '<div class="shade"></div><div class="copy"><span class="line">FLY IN</span><span>MY SPACE<i>.</i></span><span class="role">A playable 3D portfolio</span><span class="play">▶&#xFE0E;&nbsp; Play</span></div>'
    document.body.append(box)
    f.title = (t) => {
      const go = Math.max(0, Math.min(1, (t - f.GO) / 0.5)),
        shade = f.ease((t - 1.35) / 0.7) * (1 - f.ease(go))
      box.firstChild.style.opacity = shade
      ;[...box.querySelectorAll('.copy>*')].forEach((e, i) => {
        // The words stand in the same space as him: they swing in with the last of the turn and stay behind when he leaves
        const x = Math.max(0, Math.min(1, (t - 1.3 - 0.09 * i) / 0.85)),
          k = (1 - x) ** 4,
          away = go ** 2.4
        const press =
          e.className === 'play'
            ? 1 - 0.12 * Math.max(0, 1 - Math.abs(t - f.GO + 0.03) / 0.09)
            : 1
        e.style.transform = `perspective(1300px) translate3d(${-760 * k - 500 * away}px,0,${-300 * k + 900 * away}px) rotateY(${62 * k - 30 * away}deg) scale(${press})`
        e.style.opacity = Math.min(1, x * 3) * (1 - f.ease((go - 0.35) / 0.65))
        if (e.className === 'play')
          e.style.background = t > f.GO - 0.03 ? '#ffd9c4' : ''
      })
    }
    return Promise.all([
      document.fonts.load('900 100px FilmTitle'),
      document.fonts.load('500 40px FilmText'),
    ])
  }, height > width)
  const poses = []
  const step = async (dt) => {
    t += dt
    await run(
      async ([dt, film]) => {
        window.__film.title(film)
        return window.__film.step(dt)
      },
      [dt, t - (42 * 60) / 132]
    )
  }
  /** Where he is for the camera, and every joint: the next set takes him over from here. */
  const pose = () =>
    run(() => {
      const f = window.__film
      let o = f.scene.getObjectByName('Head')
      while (o.parent.parent !== f.scene) o = o.parent
      o.updateWorldMatrix(true, true)
      f.camera.updateMatrixWorld()
      const bones = {}
      o.traverse((b) => {
        if (b.isBone) bones[b.name] = b.quaternion.toArray()
      })
      return {
        suit: f.camera.matrixWorldInverse
          .clone()
          .multiply(o.matrixWorld)
          .toArray(),
        bones,
        fov: f.camera.fov,
      }
    })
  const start = from / 60
  while (t < start - 1 / 120) await step(1 / 60)
  t = start
  if (stills.length) {
    const files = []
    for (const n of stills) {
      while (t < n / 60 - 1 / 120) await step(1 / 60)
      const file = out('stills', `${name}-${n}.jpg`)
      fs.writeFileSync(file, await shot())
      files.push(file)
    }
    sheet(files, out(`${name}.jpg`), +flag('columns', 4), 480)
  } else {
    // The shutter is open for half of the frame; the mean of its moments is taken in linear light.
    const light = (p) =>
      ['r', 'g', 'b'].map((c) => `${c}='pow(val/maxval,${p})*maxval'`).join(':')
    const e = encoder(out('clips', `${flag('name', name)}.mp4`), {
      fps: 60,
      inFps: 60 * sub,
      filter:
        sub > 1
          ? `format=gbrp16le,lutrgb=${light(2.2)},tmix=frames=${sub},select='not(mod(n+1\\,${sub}))',setpts=N/60/TB,lutrgb=${light(0.4545454)}`
          : '',
    })
    const s = Date.now(),
      n = to - from,
      gap = 0.5 / 60 / sub
    for (let i = 0; i < n * sub; i++) {
      await step(i % sub === 0 ? 0.5 / 60 + gap : gap)
      await e.write(await shot())
      const f = from + (i - (i % sub)) / sub
      if (i % sub === sub >> 1 && f >= HAND) poses.push(await pose())
    }
    await e.end()
    if (poses.length)
      fs.writeFileSync(
        out('stage', `${height > width ? 'tall-' : ''}hero.json`),
        JSON.stringify(poses)
      )
    console.log(name, `${n} frames in ${Math.round((Date.now() - s) / 1000)} s`)
  }
} finally {
  await browser.close()
}
