import {
  COCKPIT_EVENT_JUMP,
  COCKPIT_EVENT_MOVE,
  COCKPIT_EVENT_VEHICLE,
  type MoveButton,
  type MoveEvent,
} from '@/components/cockpit/scene/player/player-events'
import type { PlayerInput } from '@/components/cockpit/scene/player/player-physics'

type InputController = {
  /** Held-key state, mutated in place. Readers must NOT retain a copy. */
  input: PlayerInput
  /**
   * Returns true at most once per Space press (rising edge). Consumed on
   * read so landings/takeoffs only fire on the initial keydown, not on
   * auto-repeat.
   */
  consumeSpaceEdge(): boolean
  reset(): void
  dispose(): void
}

type InputOptions = {
  /** Called on the rising edge of `E` (dock request). */
  onDockKey(): void
  onVehicleKey?(): void
  onLook?(dx: number, dy: number): void
  /** Canvas for mouse, touch and pen flight controls. */
  touchTarget?: HTMLElement
  isActive?: () => boolean
}

// True if focus is on an editable element — used to ignore WASD while typing.
function isTypingTarget(): boolean {
  const el = document.activeElement as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (el.isContentEditable) return true
  return false
}

// True if focus is on something the browser activates with Space — the key
// must reach the control instead of triggering a landing. Anchors are
// excluded: they don't activate on Space.
function isActivatableTarget(): boolean {
  const el = document.activeElement as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  if (tag === 'BUTTON' || tag === 'SUMMARY') return true
  return el.getAttribute('role') === 'button'
}

export function createInputController({
  onDockKey,
  onVehicleKey,
  onLook,
  touchTarget,
  isActive,
}: InputOptions): InputController {
  const active = () => (isActive ? isActive() : true)
  const input: PlayerInput = {
    forward: false,
    back: false,
    turnLeft: false,
    turnRight: false,
    run: false,
  }
  const held = new Set<string>()
  const buttons = new Set<MoveButton>()
  let spaceEdge = false
  let pointer: number | null = null
  let looking = false
  let startX = 0
  let startY = 0
  let stickDrive = 0
  const mount = touchTarget?.parentElement
  const stick = mount ? document.createElement('div') : null
  if (stick) {
    stick.className = 'flight-stick'
    stick.setAttribute('aria-hidden', 'true')
    stick.hidden = true
    mount?.appendChild(stick)
  }

  function sync() {
    const forward =
      held.has('w') || held.has('arrowup') || buttons.has('forward')
    const back = held.has('s') || held.has('arrowdown') || buttons.has('back')
    const drive = forward || back ? Number(forward) - Number(back) : stickDrive
    input.forward = drive > 0
    input.back = drive < 0
    input.throttle = Math.abs(drive)
    input.turnLeft =
      held.has('a') || held.has('arrowleft') || buttons.has('left')
    input.turnRight =
      held.has('d') || held.has('arrowright') || buttons.has('right')
    input.run = held.has('shift')
  }

  function releasePointer() {
    const id = pointer
    pointer = null
    looking = false
    if (id !== null && touchTarget?.hasPointerCapture?.(id))
      touchTarget.releasePointerCapture(id)
    if (stick) stick.hidden = true
    input.steer = 0
    stickDrive = 0
    sync()
  }

  function reset() {
    held.clear()
    buttons.clear()
    spaceEdge = false
    releasePointer()
  }

  const keys = new Set([
    'w',
    's',
    'a',
    'd',
    'arrowup',
    'arrowdown',
    'arrowleft',
    'arrowright',
    'shift',
  ])
  const handleDown = (e: KeyboardEvent) => {
    if (!active() || isTypingTarget() || e.altKey || e.ctrlKey || e.metaKey)
      return
    if (e.code === 'Space') {
      if (isActivatableTarget()) return
      e.preventDefault()
      if (e.repeat) return
      if (!held.has(' ')) spaceEdge = true
      held.add(' ')
      return
    }
    const key = e.key.toLowerCase()
    if (keys.has(key)) {
      if (key.startsWith('arrow')) e.preventDefault()
      if (e.repeat) return
      held.add(key)
      sync()
    } else if (!e.repeat) {
      if (key === 'e') onDockKey()
      if (key === 'q') onVehicleKey?.()
    }
  }
  const handleUp = (e: KeyboardEvent) => {
    held.delete(e.code === 'Space' ? ' ' : e.key.toLowerCase())
    sync()
  }
  const onJumpEvent = () => {
    if (active()) spaceEdge = true
  }
  const onVehicleEvent = () => {
    if (active()) onVehicleKey?.()
  }
  const onMove = ({ detail: { button, down } }: MoveEvent) => {
    if (down && active()) buttons.add(button)
    else buttons.delete(button)
    sync()
  }

  // Independent dead zones let a thumb steer in place or fly straight.
  function axis(delta: number, dead: number, travel: number) {
    const t = Math.max(
      0,
      Math.min(1, (Math.abs(delta) - dead) / (travel - dead))
    )
    return t ? Math.sign(delta) * t * (2 - t) : 0
  }
  const onPointerMove = (e: PointerEvent) => {
    if (pointer !== e.pointerId || !active()) return
    if (e.pointerType === 'mouse' && !(e.buttons & (looking ? 2 : 1))) {
      releasePointer()
      return
    }
    const dx = e.clientX - startX
    const dy = e.clientY - startY
    if (looking) {
      startX = e.clientX
      startY = e.clientY
      if (dx || dy) onLook?.(dx, dy)
      return
    }
    input.steer = axis(dx, 9, 64)
    stickDrive = axis(-dy, 11, 58)
    if (stick) {
      stick.style.setProperty('--stick-x', `${input.steer * 32}px`)
      stick.style.setProperty('--stick-y', `${-stickDrive * 32}px`)
      stick.dataset.reverse = String(stickDrive < 0)
    }
    sync()
  }
  const onPointerDown = (e: PointerEvent) => {
    if (!active() || isTypingTarget() || pointer !== null) return
    const orbit = e.pointerType === 'mouse' && e.button === 2 && !!onLook
    if (e.button !== 0 && !orbit) return
    e.preventDefault()
    if (isActivatableTarget()) (document.activeElement as HTMLElement).blur()
    looking = orbit
    pointer = e.pointerId
    try {
      touchTarget?.setPointerCapture?.(pointer)
    } catch {
      releasePointer()
      return
    }
    startX = e.clientX
    startY = e.clientY
    if (looking) return
    if (stick && mount) {
      const rect = mount.getBoundingClientRect()
      stick.style.left = `${startX - rect.left}px`
      stick.style.top = `${startY - rect.top}px`
      stick.hidden = false
    }
    onPointerMove(e)
  }
  const onContextMenu = (e: MouseEvent) => {
    if (onLook && active() && e.button === 2) e.preventDefault()
  }
  const onPointerEnd = (e: PointerEvent) => {
    if (pointer === e.pointerId) releasePointer()
  }
  const events: [string, EventListener][] = [
    ['keydown', handleDown as EventListener],
    ['keyup', handleUp as EventListener],
    ['blur', reset],
    ['pagehide', reset],
    ['pointerup', onPointerEnd as EventListener],
    ['pointercancel', onPointerEnd as EventListener],
    [COCKPIT_EVENT_JUMP, onJumpEvent],
    [COCKPIT_EVENT_VEHICLE, onVehicleEvent],
    [COCKPIT_EVENT_MOVE, onMove as EventListener],
  ]
  const pointerEvents = [
    ['pointerdown', onPointerDown],
    ['pointermove', onPointerMove],
    ['pointerup', onPointerEnd],
    ['pointercancel', onPointerEnd],
    ['lostpointercapture', onPointerEnd],
  ] as const
  touchTarget?.addEventListener('contextmenu', onContextMenu)
  for (const [name, fn] of events) window.addEventListener(name, fn)
  for (const [name, fn] of pointerEvents)
    touchTarget?.addEventListener(name, fn)

  return {
    input,
    reset,
    consumeSpaceEdge() {
      const result = spaceEdge
      spaceEdge = false
      return result
    },
    dispose() {
      reset()
      stick?.remove()
      touchTarget?.removeEventListener('contextmenu', onContextMenu)
      for (const [name, fn] of events) window.removeEventListener(name, fn)
      for (const [name, fn] of pointerEvents)
        touchTarget?.removeEventListener(name, fn)
    },
  }
}
