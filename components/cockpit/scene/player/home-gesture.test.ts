import { expect, test } from 'bun:test'
import { PerspectiveCamera, Vector2 } from 'three/webgpu'
import { createHomeDrift } from './home-drift'

function setup(width = 1440, height = 900) {
  const camera = new PerspectiveCamera(70, width / height)
  const drift = createHomeDrift()
  const tick = (dt = 1 / 60) =>
    drift.update(camera, width, height, dt, false, false)
  tick(0)
  return { drift, tick }
}

test('the hero interpolates joint motion between solver steps on fast displays', () => {
  const { drift, tick } = setup()
  const point = drift.points[2]!
  const from = point.clone()
  const to = drift.doll.points[2]!.clone()
  expect(from.distanceTo(to)).toBeGreaterThan(0)
  for (let i = 1; i <= 4; i++) {
    tick(1 / 240)
    expect(point.distanceTo(from.clone().lerp(to, i / 4))).toBeLessThan(1e-8)
  }
})

test('dragging a glove and pulling the torso produce different physical poses', () => {
  const glove = setup()
  const body = setup()
  for (const [scene, x, y] of [
    [glove, 825, 312],
    [body, 1015, 434],
  ] as const) {
    expect(scene.drift.grab(new Vector2(x, y))).toBe(true)
    scene.drift.move(new Vector2(x + 135, y - 100))
    for (let i = 0; i < 18; i++) scene.tick()
    scene.drift.leave()
  }
  expect(glove.drift.rotation.angleTo(body.drift.rotation)).toBeGreaterThan(0.1)
  expect(
    glove.drift.points[5]!.distanceTo(body.drift.points[5]!)
  ).toBeGreaterThan(0.1)
})

test('a tap transfers momentum and settles at the same rate on 30 and 120 Hz displays', () => {
  const slow = setup()
  const fast = setup()
  const idle = setup()
  for (const { drift } of [slow, fast]) {
    expect(drift.grab(new Vector2(1015, 435))).toBe(true)
    drift.poke()
    drift.leave()
  }
  for (let frame = 0; frame < 150; frame++) {
    slow.tick(1 / 30)
    idle.tick(1 / 30)
    for (let i = 0; i < 4; i++) fast.tick(1 / 120)
    expect(slow.drift.center.distanceTo(fast.drift.center)).toBeLessThan(0.0001)
    if (frame === 8)
      expect(slow.drift.rotation.angleTo(idle.drift.rotation)).toBeGreaterThan(
        0.15
      )
  }
  expect(slow.drift.center.distanceTo(idle.drift.center)).toBeLessThan(0.04)
})

test('cancelling a touch never turns it into a tap', () => {
  const a = setup(390, 844)
  const b = setup(390, 844)
  expect(a.drift.grab(new Vector2(10, 12))).toBe(false)
  expect(a.drift.grab(new Vector2(201, 287))).toBe(true)
  a.drift.leave()
  a.drift.poke()
  for (let i = 0; i < 40; i++) {
    a.tick()
    b.tick()
  }
  expect(a.drift.center.distanceTo(b.drift.center)).toBeLessThan(1e-8)
})
