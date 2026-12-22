// The site, scrolled by hand-drawn time: node scroll.mjs still <t...> | clip <from> <to> [--sub 4]
import fs from 'node:fs'
import { encoder, enter, open, out, sheet } from './lib.mjs'
import { pchip } from './pchip.mjs'
const [mode, ...rest] = process.argv.slice(2)
const cut = rest.findIndex((x) => x.startsWith('--')),
  nums = rest.slice(0, cut < 0 ? undefined : cut).map(Number)
const flag = (k, d) => {
  const i = rest.indexOf(`--${k}`)
  return i < 0 ? d : Number(rest[i + 1])
}
const { browser, page, shot } = await open({
  url: '/en',
  width: flag('w', 1920),
  height: flag('h', 1080),
  scale: flag('scale', 1),
})
try {
  await enter(page, false)
  await page.waitForSelector('[data-flight-view][data-ready]', {
    timeout: 60_000,
  })
  await page.addStyleTag({
    content: `${rest.includes('--tall') ? '.landing-section-trigger,' : ''}.home-assistant,.analytics-controls{display:none!important}html{scroll-behavior:auto!important}`,
  })
  await page.waitForTimeout(500)
  const marks = await page.evaluate(() => {
    const top = (e) => e.getBoundingClientRect().top + scrollY,
      vh = innerHeight
    const stops = [...document.querySelectorAll('.project-entry')].map((e) => {
      const i = e.querySelector('.project-info'),
        pin = parseFloat(getComputedStyle(i).top) || 0,
        s = top(e) - pin,
        travel =
          e.offsetHeight -
          i.offsetHeight -
          parseFloat(getComputedStyle(e).paddingBottom)
      return s + travel / 2
    })
    const pad = document
      .querySelector('[data-landing-pad]')
      .getBoundingClientRect()
    return {
      intro: top(document.querySelector('#intro')),
      work: top(document.querySelector('#work')),
      stops,
      land: pad.top + scrollY + pad.height / 2 - vh * 0.6,
      end: document.documentElement.scrollHeight - vh,
      vh,
    }
  })
  console.log(JSON.stringify(marks))
  const times = JSON.parse(
    fs.readFileSync(new URL('./scroll.json', import.meta.url), 'utf8')
  )
  const at = (k) =>
    typeof k === 'number'
      ? k
      : k[0] === 'p'
        ? marks.stops[+k.slice(1)]
        : marks[k]
  const pos = pchip(times.map(([t, k, off = 0]) => [t, at(k) + off * marks.vh]))
  await page.evaluate(() => window.__clock.freeze())
  if (mode === 'speed') {
    for (let t = 0; t <= 8.5; t += 0.25)
      console.log(
        t,
        Math.round(pos(t)),
        Math.round((pos(t + 0.005) - pos(t - 0.005)) / 0.01 / 60)
      )
    process.exit(0)
  }
  let t = 0
  const step = async (dt) => {
    t += dt
    await page.evaluate(
      async ([y, ms]) => {
        scrollTo(0, y)
        window.__clock.step(ms)
        await window.__clock.settle()
      },
      [pos(t), dt * 1000]
    )
  }
  const go = async (to, dt) => {
    while (t < to - dt / 2) await step(dt)
  }
  if (mode === 'still') {
    const files = []
    for (const x of nums) {
      await go(x, 1 / 30)
      const f = out('stills', `scroll-${x.toFixed(2).padStart(5, '0')}.jpg`)
      fs.writeFileSync(f, await shot())
      files.push(f)
    }
    sheet(files, out(`scroll-${flag('w', 1920)}.jpg`), 5, 384)
  } else {
    const sub = flag('sub', 4),
      [from, to] = nums,
      dt = 1 / 60 / sub
    await go(from, 1 / 60)
    // The shutter is open for half of each frame: `keep` of its `sub` moments are averaged.
    const keep = Math.max(1, Math.round(sub * flag('shutter', 0.5)))
    const e = encoder(
      out(
        'clips',
        `${rest.includes('--tall') ? 'tall-' : ''}scroll-${from}.mp4`
      ),
      {
        fps: 60,
        inFps: 60 * keep,
        filter:
          keep > 1
            ? `tmix=frames=${keep},select='not(mod(n+1\\,${keep}))',setpts=N/60/TB`
            : '',
      }
    )
    const s = Date.now(),
      n = Math.round((to - from) * 60 * sub)
    for (let i = 0; i < n; i++) {
      await step(dt)
      if (i % sub < keep) await e.write(await shot())
    }
    await e.end()
    console.log(
      `scroll ${n / sub} frames in ${Math.round((Date.now() - s) / 1000)} s`
    )
  }
} finally {
  await browser.close()
}
