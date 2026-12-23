// The second half of the site's part, drawn by the film's own set.   node stage.mjs <from beat> <to beat> [--sub 8] [--scale 1] [--w --h] [--still beat,beat] [--name x]
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { encoder, here, open, out, sheet, URL_BASE } from './lib.mjs'
const [A, Z, ...rest] = process.argv.slice(2)
const flag = (k, d) => {
  const i = rest.indexOf(`--${k}`)
  return i < 0 ? d : rest[i + 1]
}
const B = (n) => Math.round((n * 3600) / 132)
const from = B(+A) + +flag('lead', 0),
  to = B(+Z) + +flag('lag', 0),
  sub = +flag('sub', 8),
  width = +flag('w', 1920),
  height = +flag('h', 1080),
  scale = +flag('scale', 1)
const tall = height > width ? 'tall-' : '',
  name = flag('name', `${tall}stage-${A}`),
  stills = flag('still', '').split(',').filter(Boolean).map(Number)
const bundle = out('stage', `stage-${process.pid}.js`)
execFileSync(
  'bun',
  [
    'build',
    path.join(here, 'stage/stage.ts'),
    '--outfile',
    bundle,
    '--target',
    'browser',
    '--tsconfig-override',
    path.join(here, 'stage/tsconfig.json'),
  ],
  { stdio: ['ignore', 'ignore', 'inherit'] }
)
const poses = out('stage', `${tall}hero.json`)
const { browser, page, shot } = await open({
  width,
  height,
  scale,
  url: '/robots.txt',
})
try {
  await page.route('**/film-stage', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><style>html,body{margin:0;background:#05060a;overflow:hidden}</style><body></body>',
    })
  )
  await page.goto(`${URL_BASE}/film-stage`)
  await page.addScriptTag({
    content: fs.readFileSync(bundle, 'utf8'),
    type: 'module',
  })
  fs.unlinkSync(bundle)
  await page.waitForFunction(() => window.mountStage)
  await page.evaluate(
    async (hero) => {
      window.stage = await window.mountStage(hero)
    },
    fs.existsSync(poses) ? JSON.parse(fs.readFileSync(poses, 'utf8')) : null
  )
  const draw = (frame, dt) =>
    page.evaluate(
      ([b, dt]) => window.stage.draw(b, dt),
      [(frame * 132) / 3600, dt]
    )
  if (stills.length) {
    const files = []
    for (const b of stills) {
      const x = (b * 3600) / 132
      for (let i = 3; i >= 0; i--) await draw(x - i, 1 / 60)
      const file = out('stills', `${tall}stage-${b}.jpg`)
      fs.writeFileSync(file, await shot())
      files.push(file)
    }
    sheet(
      files,
      out(`${tall}stage.jpg`),
      +flag('columns', 4),
      +flag('size', 480)
    )
  } else {
    const light = (p) =>
      ['r', 'g', 'b'].map((c) => `${c}='pow(val/maxval,${p})*maxval'`).join(':')
    const e = encoder(out('clips', `${name}.mp4`), {
      fps: 60,
      inFps: 60 * sub,
      filter:
        sub > 1
          ? `format=gbrp16le,lutrgb=${light(2.2)},tmix=frames=${sub},select='not(mod(n+1\\,${sub}))',setpts=N/60/TB,lutrgb=${light(0.4545454)}`
          : '',
    })
    const s = Date.now(),
      gap = 0.5 / sub
    await draw(from - 1, 1 / 60)
    for (let n = from; n < to; n++)
      for (let k = 0; k < sub; k++) {
        await draw(n + k * gap, (k ? gap : 0.5 + gap) / 60)
        await e.write(await shot())
      }
    await e.end()
    console.log(
      name,
      `${to - from} frames in ${Math.round((Date.now() - s) / 1000)} s`
    )
  }
} finally {
  await browser.close()
}
