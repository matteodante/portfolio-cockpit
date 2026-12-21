import { expect, test } from 'bun:test'
import { Vector3 } from 'three/webgpu'
import {
  createGasWakes,
  gasDensity,
  gasVelocity,
} from '@/components/cockpit/scene/blackhole/flow'

test('the flow is confined to the tilted disk and follows the orbital shear', () => {
  const inner = new Vector3(20, 1.7, 0)
  const outer = inner.clone().multiplyScalar(2)
  expect(gasDensity(new Vector3(10, 0, 0))).toBe(0)
  expect(gasDensity(new Vector3(60, 0, 0))).toBe(0)
  expect(gasDensity(inner)).toBeCloseTo(1)
  expect(gasDensity(new Vector3(20, 14, 0))).toBeLessThan(0.001)
  const speed = gasVelocity(inner, new Vector3())
  expect(speed.dot(inner)).toBeCloseTo(0)
  expect(speed.length()).toBeGreaterThan(
    gasVelocity(outer, new Vector3()).length()
  )
})

test('co-moving objects disturb no gas, crossing bodies compress the bow and leave a cavity', () => {
  const wakes = createGasWakes()
  try {
    const data = wakes.texture.image.data as Uint8Array
    const point = new Vector3(0, 0, -23)
    const velocity = gasVelocity(point, new Vector3())
    const initialVersion = wakes.texture.version
    wakes.disturb(point, velocity, 2.4)
    expect(data.every((n) => n === 128)).toBe(true)
    expect(wakes.texture.version).toBe(initialVersion)
    expect(wakes.boundsMin.x).toBeGreaterThan(wakes.boundsMax.x)
    wakes.clear()
    expect(wakes.texture.version).toBe(initialVersion)

    wakes.disturb(point, velocity.add(new Vector3(0, 0, 24)), 2.4)
    expect(wakes.texture.version).toBe(initialVersion + 1)
    expect(wakes.boundsMin.x).toBeLessThan(point.x)
    expect(wakes.boundsMax.x).toBeGreaterThan(point.x)
    expect(wakes.boundsMin.z).toBeLessThan(point.z)
    expect(wakes.boundsMax.z).toBeGreaterThan(point.z)
    expect(data.some((n) => n < 80)).toBe(true)
    expect(data.some((n) => n > 165)).toBe(true)

    // Keep outer border texels strictly neutral so ClampToEdge never smears.
    const size = wakes.texture.image.width
    const height = wakes.texture.image.height
    for (let z = 0; z < size; z++) {
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < size; x++) {
          if (
            x === 0 ||
            x === size - 1 ||
            y === 0 ||
            y === height - 1 ||
            z === 0 ||
            z === size - 1
          ) {
            expect(data[x + size * (y + height * z)]).toBe(128)
          }
        }
      }
    }

    wakes.clear()
    expect(wakes.texture.version).toBe(initialVersion + 2)
    wakes.disturb(new Vector3(0, 0, -114), velocity, 2.4)
    expect(data.every((n) => n === 128)).toBe(true)
    wakes.clear()
    expect(wakes.texture.version).toBe(initialVersion + 2)
  } finally {
    wakes.texture.dispose()
  }
})
