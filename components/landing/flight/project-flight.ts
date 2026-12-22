import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { downloadModel } from '@/components/cockpit/scene/player/model-download'
import {
  DWELL,
  type FlightKey,
  stopAt,
} from '@/components/landing/flight/flight-path'
import type { createFlightScene } from '@/components/landing/flight/flight-scene'

type FlightScene = Awaited<ReturnType<typeof createFlightScene>>
type ProjectIds = Parameters<typeof createFlightScene>[1]

export function canFly() {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean }
  }
  return 'WebGL2RenderingContext' in window && !connection?.saveData
}

const clamp = (value: number) => Math.max(0, Math.min(1, value))

/**
 * One 3D flight behind the projects and the contact section. The page keeps
 * its native scroll and its text; this only reads where they are.
 */
export function createProjectFlight(
  root: HTMLElement,
  onProgress: (loaded: number) => void,
  onFail: () => void
) {
  const view = root.querySelector<HTMLElement>('[data-flight-view]')
  const work = root.querySelector<HTMLElement>('#work')
  const opening = root.querySelector<HTMLElement>('[data-flight-opening]')
  const directory = root.querySelector<HTMLElement>('.project-directory')
  const pad = root.querySelector<HTMLElement>('[data-landing-pad]')
  const finish = root.querySelector<HTMLElement>('.landing-end')
  const entries = Array.from(
    root.querySelectorAll<HTMLElement>('.project-entry')
  )
  if (!(view && work && opening && directory && pad && finish)) return

  const infos = entries.flatMap(
    (entry) => entry.querySelector<HTMLElement>('.project-info') ?? []
  )
  let keys: FlightKey[] = []
  let ranges: { start: number; end: number }[] = []
  let workTop = 0
  let finishTop = 0
  let openingHeight = 1
  let viewport = window.innerHeight
  let padBox = { x: 0, y: 0, height: 0 }
  let scene: FlightScene | undefined
  let canvas: HTMLCanvasElement | undefined
  let disposed = false
  let frame = 0
  let previous = 0
  let clock = 0
  let stop = -1
  let ratio = 1
  let slow = 0
  let smoothed = 16
  let size = ''
  const pointer = { x: 0, y: 0 }
  const aim = { x: 0, y: 0 }
  const compact = window.innerWidth < 800

  const measure = () => {
    if (disposed) return
    const scroll = window.scrollY
    viewport = window.innerHeight
    const top = (element: HTMLElement) =>
      element.getBoundingClientRect().top + scroll
    workTop = top(work)
    finishTop = top(finish)
    openingHeight = opening.offsetHeight
    ranges = infos.map((info, i) => {
      const entry = entries[i]
      if (!entry) return { start: 0, end: 0 }
      const pinned = Number.parseFloat(getComputedStyle(info).top) || 0
      const start = top(entry) - pinned
      const padding = Number.parseFloat(getComputedStyle(entry).paddingBottom)
      const travel = entry.offsetHeight - info.offsetHeight - padding
      return { start, end: start + Math.max(1, travel) }
    })
    const box = pad.getBoundingClientRect()
    padBox = {
      x: box.left + box.width / 2,
      y: box.top + scroll + box.height / 2,
      height: box.height,
    }
    const end = document.documentElement.scrollHeight - viewport
    const list = top(directory) + directory.offsetHeight / 2 - viewport * 0.5
    keys = [
      [workTop - viewport * 0.55, -1],
      ...ranges.flatMap(({ start, end: finish }, i): FlightKey[] => [
        [start, i - DWELL],
        [finish, i + DWELL],
      ]),
      [list, infos.length],
      [
        Math.max(list + 1, Math.min(end, padBox.y - viewport * 0.6)),
        infos.length + 1,
      ],
    ]
    resize()
  }

  const resize = () => {
    if (!scene) return
    const width = view.clientWidth
    const height = view.clientHeight
    const next = `${width}:${height}:${ratio}`
    if (next === size) return
    size = next
    scene.resize(width, height, ratio)
  }

  /** Text stays native HTML; it only fades while it is on the move. */
  const syncText = (scroll: number) => {
    opening.style.setProperty(
      '--opening',
      clamp(
        (scroll - workTop) / Math.max(1, openingHeight - viewport * 0.6)
      ).toFixed(4)
    )
    for (const [i, { start, end }] of ranges.entries()) {
      const info = infos[i]
      if (!info) continue
      const away =
        scroll < start
          ? (start - scroll) / (viewport * 0.28)
          : (scroll - end) / (viewport * 0.2)
      info.style.setProperty('--away', clamp(away).toFixed(3))
    }
    // Leave the sky of the previous sections alone until the flight begins.
    const arrival = clamp(
      (scroll - workTop + viewport * 0.8) / (viewport * 0.6)
    )
    view.style.opacity = arrival.toFixed(3)
    // The sky ends with the contact section, not under the page's footer.
    const left = finishTop - scroll
    view.style.clipPath = `inset(0 0 calc(100% - ${Math.max(0, left)}px) 0)`
    return arrival > 0 && left > 0
  }

  const tune = (delta: number) => {
    smoothed += (Math.min(delta, 100) - smoothed) * 0.06
    slow = smoothed > 24 ? slow + 1 : 0
    if (slow < 45 || !scene) return
    slow = 0
    smoothed = 16
    if (ratio > 1) ratio = Math.max(1, ratio * 0.8)
    else {
      scene.shadows = false
      ratio = Math.max(0.75, ratio * 0.9)
    }
    resize()
  }

  const tick = (now: number) => {
    frame = 0
    if (disposed) return
    const delta = previous ? now - previous : 16
    previous = now
    const dt = Math.min(delta, 50) / 1000
    clock += dt
    const scroll = window.scrollY
    const visible = syncText(scroll)
    if (visible && scene) {
      const target = stopAt(keys, scroll)
      const before = stop
      // Anchors and reloads jump; a scroll eases over a few frames.
      if (Math.abs(target - stop) > 1.6) stop = target
      else stop += (target - stop) * (1 - Math.exp(-dt * 7.5))
      pointer.x += (aim.x - pointer.x) * (1 - Math.exp(-dt * 4))
      pointer.y += (aim.y - pointer.y) * (1 - Math.exp(-dt * 4))
      scene.render({
        stop,
        time: clock,
        speed: (stop - before) / Math.max(dt, 0.001),
        pointer,
        pad: { ...padBox, y: padBox.y - scroll },
      })
      tune(delta)
      wake()
    } else previous = 0
  }
  function wake() {
    if (!(frame || disposed || document.hidden))
      frame = requestAnimationFrame(tick)
  }
  const onVisibility = () => {
    previous = 0
    if (document.hidden) {
      cancelAnimationFrame(frame)
      frame = 0
    } else wake()
  }
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    aim.x = (event.clientX / window.innerWidth) * 2 - 1
    aim.y = (event.clientY / window.innerHeight) * 2 - 1
  }

  const start = async () => {
    // A lost context cannot be reused, so every attempt draws on a new canvas.
    canvas = document.createElement('canvas')
    canvas.addEventListener('webglcontextlost', fail)
    view.prepend(canvas)
    void downloadModel('astronaut')
    void downloadModel('ship')
    onProgress(0.08)
    try {
      const { createFlightScene: create } = await import(
        '@/components/landing/flight/flight-scene'
      )
      const ids = entries.map(
        (entry) => entry.dataset.projectId
      ) as unknown as ProjectIds
      if (disposed) return
      onProgress(0.25)
      const ready = await create(canvas, ids, compact, (loaded) => {
        if (!disposed) onProgress(0.25 + loaded * 0.7)
      })
      if (disposed) return ready.dispose()
      scene = ready
      ratio = Math.min(window.devicePixelRatio || 1, compact ? 1.7 : 1.6)
      measure()
      stop = stopAt(keys, window.scrollY)
      view.setAttribute('data-ready', '')
      onProgress(1)
      wake()
    } catch (error) {
      if (disposed) return
      console.warn('The 3D flight is unavailable, showing the list', error)
      fail()
    }
  }
  function fail() {
    if (disposed) return
    destroy()
    onFail()
  }

  function destroy() {
    disposed = true
    cancelAnimationFrame(frame)
    ScrollTrigger.removeEventListener('refresh', measure)
    window.removeEventListener('scroll', wake)
    window.removeEventListener('pointermove', onPointer)
    document.removeEventListener('visibilitychange', onVisibility)
    canvas?.removeEventListener('webglcontextlost', fail)
    canvas?.remove()
    scene?.dispose()
    view?.removeAttribute('data-ready')
    view?.style.removeProperty('opacity')
    view?.style.removeProperty('clip-path')
    opening?.style.removeProperty('--opening')
    for (const info of infos) info.style.removeProperty('--away')
  }

  measure()
  syncText(window.scrollY)
  ScrollTrigger.addEventListener('refresh', measure)
  window.addEventListener('scroll', wake, { passive: true })
  window.addEventListener('pointermove', onPointer, { passive: true })
  document.addEventListener('visibilitychange', onVisibility)
  void start()
  return destroy
}
