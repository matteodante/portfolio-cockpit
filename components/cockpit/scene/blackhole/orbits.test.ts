import { expect, test } from 'bun:test'
import { DataUtils } from 'three/webgpu'
import {
  CRITICAL_IMPACT,
  DISK_INNER,
  DISK_OUTER,
  LENS_OUTER,
} from '@/components/cockpit/scene/blackhole/blackhole-config'
import {
  ANGLE_LIMIT,
  ANGLE_STEPS,
  createOrbitTable,
  IMPACT_STEPS,
} from '@/components/cockpit/scene/blackhole/orbits'

const { data, width } = createOrbitTable().image
if (!(data instanceof Uint16Array))
  throw new Error('Expected half-float orbit data')
const sample = (x: number, row: number, channel = 0) =>
  DataUtils.fromHalfFloat(data[(row * width + x) * 2 + channel]!)

function lookup(x: number, t: number, channel = 0) {
  const idx = t * ANGLE_STEPS
  const i = Math.floor(idx)
  return (
    sample(x, i, channel) * (1 - (idx - i)) +
    sample(x, Math.ceil(idx), channel) * (idx - i)
  )
}

test('the critical ray approaches the photon sphere between captured and escaping rays', () => {
  const critical = IMPACT_STEPS
  const spread = Math.round(0.1 * IMPACT_STEPS)
  expect(sample(critical - spread, ANGLE_STEPS)).toBe(1)
  expect(sample(critical, ANGLE_STEPS)).toBeCloseTo(2 / 3, 3)
  expect(sample(critical + spread, ANGLE_STEPS)).toBe(0)
  expect(sample(critical - 1, ANGLE_STEPS)).toBeGreaterThan(2 / 3)
  expect(sample(critical + 1, ANGLE_STEPS)).toBeLessThan(2 / 3)
})

test('the transfer covers all emitting orbits without clipping at the edge of the lens', () => {
  const maxImpact = DISK_OUTER / Math.sqrt(1 - 1 / DISK_OUTER)
  expect(DISK_INNER).toBeGreaterThan(1.5)
  expect(maxImpact / CRITICAL_IMPACT).toBeLessThan(LENS_OUTER)
  expect(LENS_OUTER).toBeLessThanOrEqual(
    1 + ((width - 1) / IMPACT_STEPS - 1) ** 2
  )
  expect(ANGLE_LIMIT).toBeGreaterThan(2 * Math.PI)
})

test('the inbound lookup returns the observer radius for near and distant cameras', () => {
  for (const x of [70, 185, IMPACT_STEPS, 249, 367, width - 1]) {
    const q = x / IMPACT_STEPS - 1
    const impact = CRITICAL_IMPACT * (1 + q * Math.abs(q))
    for (const row of [18, 30, 50, 95, 160, 224]) {
      const expected = row / ANGLE_STEPS
      // Only test rays inside the local view cone.
      if (impact * expected * Math.sqrt(1 - expected) >= 0.99) continue
      const alpha = Math.asin(
        Math.max(impact, CRITICAL_IMPACT) * expected * Math.sqrt(1 - expected)
      )
      const angle = lookup(x, (alpha * 2) / Math.PI, 1)
      const u = lookup(x, angle / ANGLE_LIMIT)
      expect(u).toBeCloseTo(expected, 3)
    }
  }
})

test('turning through a tangent sees the same disk from either side', () => {
  for (const x of [256, 307, 415, 509]) {
    const turn = sample(x, ANGLE_STEPS, 1)
    for (const phi of [0.1, 0.4, 0.9]) {
      const incoming = lookup(x, (turn + phi) / ANGLE_LIMIT)
      const outgoing = lookup(x, (turn - phi) / ANGLE_LIMIT)
      // Both the inverse radius and the turning angle are half floats.
      expect(Math.abs(outgoing - incoming)).toBeLessThan(0.001)
    }
  }
})

test('photons from the outer disk can reach the observer after a half turn', () => {
  const phi = 1.32
  const at = (turn: number) =>
    Math.round(((phi + turn * Math.PI) * ANGLE_STEPS) / ANGLE_LIMIT)
  let indirect = 0
  for (let x = IMPACT_STEPS; x < width; x++) {
    const direct = sample(x, at(0))
    const folded = sample(x, at(1))
    if (
      direct > 1 / DISK_INNER &&
      folded > 1 / DISK_OUTER &&
      folded < 1 / DISK_INNER
    )
      indirect++
  }
  expect(indirect).toBeGreaterThan(1)
})
