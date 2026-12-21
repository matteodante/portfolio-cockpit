import { afterEach, beforeEach, expect, test } from 'bun:test'
import {
  COCKPIT_EVENT_VEHICLE,
  setMoveButton,
} from '@/components/cockpit/scene/player/player-events'
import { createInputController } from '@/components/cockpit/scene/player/player-input'

const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')
const documentDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  'document'
)
let eventWindow: EventTarget
let canvas: EventTarget
let controller: ReturnType<typeof createInputController>

beforeEach(() => {
  eventWindow = new EventTarget()
  canvas = new EventTarget()
  Object.defineProperty(globalThis, 'window', {
    value: eventWindow,
    configurable: true,
  })
  Object.defineProperty(globalThis, 'document', {
    value: { activeElement: null },
    configurable: true,
  })
  controller = createInputController({
    onDockKey: () => undefined,
    touchTarget: canvas as HTMLElement,
  })
})

afterEach(() => {
  controller.dispose()
  if (windowDescriptor) {
    Object.defineProperty(globalThis, 'window', windowDescriptor)
  } else Reflect.deleteProperty(globalThis, 'window')
  if (documentDescriptor) {
    Object.defineProperty(globalThis, 'document', documentDescriptor)
  } else Reflect.deleteProperty(globalThis, 'document')
})

function pointer(type: string, x = 100, y = 100, id = 1) {
  const event = Object.assign(new Event(type, { cancelable: true }), {
    clientX: x,
    clientY: y,
    pointerId: id,
    button: 0,
  })
  canvas.dispatchEvent(event)
  return event
}

test('Space activates a focused button until the player returns to the canvas', () => {
  const focus = document as unknown as {
    activeElement: { tagName: string; blur(): void } | null
  }
  focus.activeElement = {
    tagName: 'BUTTON',
    blur() {
      focus.activeElement = null
    },
  }
  const press = () =>
    eventWindow.dispatchEvent(
      Object.assign(new Event('keydown', { cancelable: true }), {
        key: ' ',
        code: 'Space',
      })
    )
  expect(press()).toBe(true)
  expect(controller.consumeSpaceEdge()).toBe(false)
  pointer('pointerdown')
  expect(press()).toBe(false)
  expect(controller.consumeSpaceEdge()).toBe(true)
})

const turn = (down: boolean) => setMoveButton('left', down)

test('secondary drag looks without driving and ends on release or focus loss', () => {
  controller.dispose()
  const deltas: number[][] = []
  let active = true
  controller = createInputController({
    onDockKey: () => undefined,
    isActive: () => active,
    onLook: (dx, dy) => deltas.push([dx, dy]),
    touchTarget: canvas as HTMLElement,
  })
  const right = (type: string, clientX = 0, clientY = 0) => {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      clientX,
      clientY,
      pointerId: 6,
      button: 2,
      buttons: 2,
      pointerType: 'mouse',
    })
    canvas.dispatchEvent(event)
    return event.defaultPrevented
  }

  expect(right('pointerdown')).toBe(true)
  right('pointermove', 94, -82)
  right('pointermove', 97, -80)
  expect(right('contextmenu')).toBe(true)
  expect(controller.input.forward).toBe(false)
  expect(controller.input.back).toBe(false)
  expect(controller.input.steer ?? 0).toBe(0)
  right('pointerup')
  right('pointermove', 50, 80)
  right('pointerdown')
  eventWindow.dispatchEvent(new Event('blur'))
  right('pointermove', 22, 38)
  expect(deltas).toEqual([
    [94, -82],
    [3, 2],
  ])
  pointer('pointerdown')
  pointer('pointermove', 100, 25)
  expect(controller.input.forward).toBe(true)
  pointer('pointerup')
  active = false
  expect(right('pointerdown')).toBe(false)
  expect(right('contextmenu')).toBe(false)
})

test('two thumbs can independently drive and turn, including release and reset', () => {
  setMoveButton('forward', true)
  setMoveButton('right', true)
  expect(controller.input).toMatchObject({
    forward: true,
    turnRight: true,
    throttle: 1,
  })
  setMoveButton('forward', false)
  expect(controller.input).toMatchObject({
    forward: false,
    turnRight: true,
    throttle: 0,
  })
  setMoveButton('back', true)
  setMoveButton('right', false)
  expect(controller.input).toMatchObject({
    back: true,
    turnRight: false,
    throttle: 1,
  })
  controller.reset()
  expect(controller.input).toMatchObject({
    back: false,
    turnRight: false,
    throttle: 0,
  })
})

test('lifting the canvas finger releases thrust while a turn stays held', () => {
  pointer('pointerdown')
  pointer('pointermove', 100, 30)
  turn(true)
  expect(controller.input.forward).toBe(true)
  expect(controller.input.turnLeft).toBe(true)
  pointer('pointerup')
  expect(controller.input.forward).toBe(false)
  expect(controller.input.turnLeft).toBe(true)
  turn(false)
  expect(controller.input.turnLeft).toBe(false)
})

test('a finger on the turn button does not prevent canvas thrust', () => {
  turn(true)
  pointer('pointerdown')
  pointer('pointermove', 100, 30)
  expect(controller.input.forward).toBe(true)
  turn(false)
  expect(controller.input.forward).toBe(true)
  pointer('pointerup')
  expect(controller.input.forward).toBe(false)
})

test('cancel and pause clear thrust and held touch controls', () => {
  pointer('pointerdown')
  pointer('pointermove', 100, 30)
  turn(true)
  pointer('pointercancel')
  expect(controller.input.forward).toBe(false)
  controller.reset()
  expect(controller.input.turnLeft).toBe(false)
  expect(controller.input.turnRight).toBe(false)
  pointer('pointerdown')
  expect(controller.input.forward).toBe(false)
  pointer('pointermove', 100, 30)
  expect(controller.input.forward).toBe(true)
})

test('a press and a horizontal drag only steer, and a release outside the canvas stops both axes', () => {
  pointer('pointerdown')
  expect(controller.input).toMatchObject({
    forward: false,
    back: false,
    throttle: 0,
  })
  pointer('pointermove', 160, 94)
  expect(controller.input.steer).toBeGreaterThan(0.9)
  expect(controller.input.throttle).toBe(0)
  pointer('pointermove', 160, 75)
  expect(controller.input.forward).toBe(true)
  expect(controller.input.throttle).toBeGreaterThan(0)
  expect(controller.input.throttle).toBeLessThan(1)
  eventWindow.dispatchEvent(
    Object.assign(new Event('pointerup'), { pointerId: 1 })
  )
  expect(controller.input).toMatchObject({
    forward: false,
    back: false,
    steer: 0,
    throttle: 0,
  })
})

test('opposing keys cancel and a key repeat cannot restart flight after a pause', () => {
  const key = (type: string, key: string, repeat = false) =>
    eventWindow.dispatchEvent(Object.assign(new Event(type), { key, repeat }))
  key('keydown', 'w')
  key('keydown', 's')
  expect(controller.input.throttle).toBe(0)
  key('keyup', 's')
  expect(controller.input.forward).toBe(true)
  controller.reset()
  key('keydown', 'w', true)
  expect(controller.input.forward).toBe(false)
})

test('releasing a touch control preserves a held keyboard turn', () => {
  const key = (type: string) => {
    const event = new Event(type)
    Object.defineProperty(event, 'key', { value: 'd' })
    eventWindow.dispatchEvent(event)
  }
  key('keydown')
  turn(true)
  turn(false)
  expect(controller.input.turnRight).toBe(true)
  pointer('pointerdown')
  pointer('pointercancel')
  expect(controller.input.turnRight).toBe(true)
  key('keyup')
  expect(controller.input.turnRight).toBe(false)
})

test('inactive controller leaves Space and touch scroll unintercepted', () => {
  controller.dispose()
  let docked = 0
  controller = createInputController({
    onDockKey: () => {
      docked += 1
    },
    touchTarget: canvas as HTMLElement,
    isActive: () => false,
  })

  const spaceEvent = new Event('keydown', { cancelable: true })
  Object.defineProperties(spaceEvent, {
    code: { value: 'Space' },
    key: { value: ' ' },
  })
  eventWindow.dispatchEvent(spaceEvent)
  expect(spaceEvent.defaultPrevented).toBe(false)
  expect(controller.consumeSpaceEdge()).toBe(false)

  const dockEvent = new Event('keydown', { cancelable: true })
  Object.defineProperty(dockEvent, 'key', { value: 'e' })
  eventWindow.dispatchEvent(dockEvent)
  expect(docked).toBe(0)

  const touchEvent = pointer('pointerdown')
  expect(touchEvent.defaultPrevented).toBe(false)
  expect(controller.input.forward).toBe(false)
})

test('switch vehicle is shared by touch and Q, ignoring repeat and paused input', () => {
  controller.dispose()
  let toggles = 0
  let active = true
  controller = createInputController({
    onDockKey: () => undefined,
    onVehicleKey: () => {
      toggles++
    },
    isActive: () => active,
  })
  const press = (repeat: boolean) =>
    eventWindow.dispatchEvent(
      Object.assign(new Event('keydown'), { key: 'Q', repeat })
    )
  press(false)
  press(true)
  eventWindow.dispatchEvent(new Event(COCKPIT_EVENT_VEHICLE))
  active = false
  press(false)
  eventWindow.dispatchEvent(new Event(COCKPIT_EVENT_VEHICLE))
  expect(toggles).toBe(2)
})

test('drag is proportional, recenters and brakes without a timer', () => {
  pointer('pointerdown')
  pointer('pointermove', 105)
  expect(controller.input.steer).toBe(0)
  pointer('pointermove', 130)
  expect(controller.input.steer).toBeGreaterThan(0)
  expect(controller.input.steer).toBeLessThan(1)
  pointer('pointermove', 17)
  expect(controller.input.steer).toBe(-1)
  pointer('pointermove', 100, 149)
  expect(controller.input).toMatchObject({
    steer: 0,
    back: true,
    forward: false,
  })
  pointer('pointermove', 100, 100)
  expect(controller.input).toMatchObject({ back: false, forward: false })
  pointer('pointermove', 100, 42)
  expect(controller.input).toMatchObject({
    back: false,
    forward: true,
    throttle: 1,
  })
  pointer('pointerup')
  expect(controller.input.forward).toBe(false)
})

test('secondary pointers never hijack the stick, lost capture preserves keyboard input', () => {
  eventWindow.dispatchEvent(Object.assign(new Event('keydown'), { key: 'w' }))
  pointer('pointerdown')
  pointer('pointermove', 180)
  pointer('pointerdown', 120, 180, 2)
  pointer('pointerup', 120, 180, 2)
  expect(controller.input.steer).toBe(1)
  pointer('lostpointercapture')
  expect(controller.input).toMatchObject({ steer: 0, forward: true })
  eventWindow.dispatchEvent(new Event('blur'))
  expect(controller.input.forward).toBe(false)
})

test('arrows and letters can be held together and a blur clears queued actions', () => {
  const send = (type: string, key: string, code = '') =>
    eventWindow.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), { key, code })
    )
  expect(send('keydown', 'ArrowLeft')).toBe(false)
  send('keydown', 'a')
  send('keyup', 'ArrowLeft')
  expect(controller.input.turnLeft).toBe(true)
  send('keydown', ' ', 'Space')
  eventWindow.dispatchEvent(new Event('blur'))
  expect(controller.consumeSpaceEdge()).toBe(false)
  expect(controller.input.turnLeft).toBe(false)
})
