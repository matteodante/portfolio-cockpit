import { Vector2 } from 'three/webgpu'
import type { HomeDrift } from './home-drift'

// The browser keeps vertical pan and pinch. A pointercancel releases the
// constraint without applying an extra throw.
export function bindHomeGesture(
  hero: HTMLElement,
  drift: HomeDrift,
  active: () => boolean
) {
  let pointer: number | null = null
  const point = new Vector2()
  const down = new Vector2()
  const offset = new Vector2()
  let pressedAt = 0
  let moved = false

  function clear() {
    if (pointer !== null && hero.hasPointerCapture(pointer))
      hero.releasePointerCapture(pointer)
    pointer = null
    drift.leave()
    hero.removeAttribute('data-pilot')
  }

  function handle(event: PointerEvent) {
    if (!event.isPrimary || (pointer !== null && pointer !== event.pointerId))
      return
    if (
      !active() ||
      event.type === 'pointercancel' ||
      event.type === 'lostpointercapture' ||
      (event.type === 'pointerleave' && pointer === null)
    )
      return clear()
    if (
      pointer === null &&
      event.target instanceof Element &&
      event.target.closest('button,a,input,.play-hero-copy')
    )
      return clear()
    // A captured drag is relative to the press. Avoid a layout read on every
    // touch sample, and let the browser take over a vertical swipe.
    if (pointer === null) {
      if (
        event.type !== 'pointerdown' &&
        (event.type !== 'pointermove' || event.pointerType !== 'mouse')
      )
        return
      const box = hero.getBoundingClientRect()
      offset.set(box.left, box.top)
    }
    point.set(event.clientX, event.clientY).sub(offset)
    if (event.type === 'pointerdown') {
      if (event.button !== 0 || !drift.grab(point)) return
      hero.setPointerCapture(event.pointerId)
      pointer = event.pointerId
      down.copy(point)
      moved = false
      pressedAt = event.timeStamp
      hero.dataset.pilot = 'held'
    } else if (event.type === 'pointerup') {
      if (pointer === null) return
      if (
        !moved &&
        point.distanceTo(down) < 9 &&
        event.timeStamp - pressedAt < 400
      )
        drift.poke()
      clear()
    } else if (
      event.type === 'pointermove' &&
      (pointer !== null || event.pointerType === 'mouse')
    ) {
      if (pointer !== null && !moved) {
        const dx = Math.abs(point.x - down.x)
        const dy = Math.abs(point.y - down.y)
        if (event.pointerType === 'touch' && (dx < 6 || dy > dx)) return
        moved = point.distanceToSquared(down) > 81
      }
      const hit = drift.move(point)
      if (pointer === null) {
        if (!hit) hero.removeAttribute('data-pilot')
        else if (hero.dataset.pilot !== 'near') hero.dataset.pilot = 'near'
      }
    }
  }

  const events = [
    'pointerdown',
    'pointermove',
    'pointerup',
    'pointercancel',
    'pointerleave',
    'lostpointercapture',
  ] as const
  for (const name of events)
    hero.addEventListener(name, handle, { passive: true })
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', clear)
  return {
    clear,
    dispose() {
      clear()
      for (const name of events) hero.removeEventListener(name, handle)
      window.removeEventListener('blur', clear)
      document.removeEventListener('visibilitychange', clear)
    },
  }
}
