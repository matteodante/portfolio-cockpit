// A browser whose clock moves only when told to: every picture of the site or the game is made at its own exact time.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

export const here = import.meta.dirname
export const URL_BASE = process.env.SITE ?? 'http://127.0.0.1:4477'
export const out = (...p) => {
  const f = path.join(here, 'out', ...p)
  fs.mkdirSync(path.dirname(f), { recursive: true })
  return f
}

function clock() {
  const real = {
    now: performance.now.bind(performance),
    raf: window.requestAnimationFrame.bind(window),
    caf: window.cancelAnimationFrame.bind(window),
    date: Date.now.bind(Date),
  }
  let frozen = false,
    t = 0,
    offset = 0,
    id = 1e6,
    queue = new Map()
  const now = () => (frozen ? t : real.now() + offset)
  performance.now = now
  Date.now = () => Math.round(performance.timeOrigin + now())
  window.requestAnimationFrame = (f) => {
    if (!frozen) return real.raf((x) => f(x + offset))
    queue.set(++id, f)
    return id
  }
  window.cancelAnimationFrame = (i) => {
    if (!queue.delete(i)) real.caf(i)
  }
  window.__clock = {
    now,
    freeze() {
      t = real.now() + offset
      frozen = true
    },
    step(ms) {
      t += ms
      for (const a of document.getAnimations()) {
        if (a.playState === 'running') a.pause()
        if (a.playState === 'paused')
          a.currentTime =
            Number(a.currentTime ?? 0) + ms * (a.playbackRate || 1)
      }
      const q = [...queue.values()]
      queue.clear()
      for (const f of q) f(t)
    },
    settle: () => new Promise((r) => real.raf(() => real.raf(r))),
  }
}

export async function open({
  width = 1920,
  height = 1080,
  scale = 1,
  url = '/en?quality=high',
  init,
} = {}) {
  const browser = await chromium.launch({
    args: [
      `--use-angle=${process.platform === 'darwin' ? 'metal' : 'd3d11'}`,
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--enable-unsafe-webgpu',
      '--force-color-profile=srgb',
      '--hide-scrollbars',
      '--disable-frame-rate-limit',
      '--disable-gpu-vsync',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    locale: 'en-US',
  })
  page.on('pageerror', (e) => console.error('[page]', e.message.slice(0, 300)))
  page.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      !/404|401|Failed to load/.test(m.text()) &&
      console.error('[console]', m.text().slice(0, 300))
  )
  await page.addInitScript(clock)
  if (init) await page.addInitScript(init)
  await page.goto(URL_BASE + url)
  const cdp = await page.context().newCDPSession(page)
  // The capture ignores deviceScaleFactor unless it is asked for a region: the region is in document pixels.
  const shot = async (format = 'jpeg') => {
    const clip =
      scale === 1
        ? {}
        : {
            clip: {
              x: 0,
              y: await page.evaluate(() => scrollY),
              width,
              height,
              scale,
            },
          }
    const { data } = await cdp.send('Page.captureScreenshot', {
      format,
      ...(format === 'jpeg' ? { quality: 96 } : {}),
      optimizeForSpeed: true,
      captureBeyondViewport: false,
      ...clip,
    })
    return Buffer.from(data, 'base64')
  }
  return {
    browser,
    page,
    cdp,
    shot,
    step: (ms) =>
      page.evaluate(async (ms) => {
        window.__clock.step(ms)
        await window.__clock.settle()
      }, ms),
  }
}

/** Waits for the opening screen to leave, then for the flight if `play` is set. */
export async function enter(page, play) {
  await page.waitForFunction(
    () => !document.querySelector('.home-loader'),
    null,
    { timeout: 90_000 }
  )
  if (!play) return
  await page.click('.play-hero-cta')
  await page.waitForSelector('.cockpit-hud', { timeout: 90_000 })
}

export function encoder(
  file,
  { fps = 60, inFps = fps, filter = '', width, height } = {}
) {
  const ff = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(inFps),
      '-i',
      '-',
      '-vf',
      [
        filter,
        `fps=${fps}`,
        'scale=out_color_matrix=bt709:out_range=tv',
        'format=yuv420p',
      ]
        .filter(Boolean)
        .join(','),
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '10',
      '-g',
      '15',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-color_range',
      'tv',
      file,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] }
  )
  const done = new Promise((r, j) =>
    ff.on('close', (c) => (c ? j(new Error(`ffmpeg ${c}`)) : r()))
  )
  return {
    write: async (b) => {
      if (!ff.stdin.write(b))
        await new Promise((r) => ff.stdin.once('drain', r))
    },
    end: () => (ff.stdin.end(), done),
  }
}

export function sheet(files, to, columns = 3, width = 640) {
  const r = spawnSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      ...files.flatMap((f) => ['-i', f]),
      '-filter_complex',
      `${files.map((_, i) => `[${i}]scale=${width}:-2,setsar=1[a${i}]`).join(';')};${files.map((_, i) => `[a${i}]`).join('')}concat=n=${files.length}:v=1,tile=${columns}x${Math.ceil(files.length / columns)}[o]`,
      '-map',
      '[o]',
      '-frames:v',
      '1',
      to,
    ],
    { stdio: 'inherit' }
  )
  if (r.status) throw new Error('sheet')
}
