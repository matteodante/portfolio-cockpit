import { expect, test } from 'bun:test'
import { PerspectiveCamera } from 'three/webgpu'
import { createHomeDrift } from '@/components/cockpit/scene/player/home-drift'

test('the standby pose leaves space for the title when the screen rotates', () => {
  const drift = createHomeDrift()
  const camera = new PerspectiveCamera(70)
  camera.position.set(6, 3, -114)
  camera.lookAt(6, 1, -108)
  camera.updateMatrixWorld()
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 1180],
    [844, 390],
    [320, 568],
  ] as const) {
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    drift.update(camera, width, height, 0, false, false)
    const ndc = drift.center.clone().project(camera)
    const x = (1 + ndc.x) / 2
    const y = (1 - ndc.y) / 2
    if (width > height) {
      expect(x).toBeGreaterThan(0.65)
      expect(y).toBeCloseTo(0.5, 1)
    } else {
      expect(x).toBeCloseTo(0.5, 1)
      expect(y).toBeLessThan(0.36)
    }
    expect(ndc.z).toBeLessThan(1)
    expect(ndc.z).toBeGreaterThan(0)
  }
})

test('the idle suit flexes without drifting away or depending on frame rate', () => {
  const camera = new PerspectiveCamera(70, 1.6)
  const slow = createHomeDrift()
  const fast = createHomeDrift()
  const start = slow.doll.points.map((point) => point.clone())
  for (let frame = 0; frame < 180; frame++) {
    slow.update(camera, 1440, 900, 1 / 30, false, false)
    for (let i = 0; i < 2; i++)
      fast.update(camera, 1440, 900, 1 / 60, false, false)
  }
  for (const i of [5, 8, 11, 14]) {
    const point = slow.doll.points[i]!
    expect(point.distanceTo(start[i]!)).toBeGreaterThan(0.01)
    expect(point.distanceTo(start[i]!)).toBeLessThan(0.5)
    expect(point.distanceTo(fast.doll.points[i]!)).toBeLessThan(1e-6)
  }
})

test('launch blends into flight, resets on exit and yields immediately on skip', () => {
  const camera = new PerspectiveCamera(70, 1.6)
  const drift = createHomeDrift()
  const launch = () => drift.update(camera, 1440, 900, 0.04, true, false)
  expect(drift.weight).toBe(1)
  for (let i = 0; i < 12; i++) launch()
  expect(drift.weight).toBeCloseTo(0.5)
  for (let i = 0; i < 13; i++) launch()
  expect(drift.weight).toBe(0)
  drift.update(camera, 1440, 900, 0, false, false)
  expect(drift.weight).toBe(1)
  drift.update(camera, 1440, 900, 0, true, true)
  expect(drift.weight).toBe(0)
})
