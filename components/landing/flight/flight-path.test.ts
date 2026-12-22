import { describe, expect, test } from 'bun:test'
import {
  type FlightKey,
  stopAt,
  storyAt,
} from '@/components/landing/flight/flight-path'

const keys: FlightKey[] = [
  [0, -1],
  [900, -0.12],
  [1300, 0.12],
  [1700, 0.88],
  [2100, 1.12],
  [3000, 2],
]

describe('flight path', () => {
  test('passes through every key and holds at both ends', () => {
    for (const [scroll, stop] of keys)
      expect(stopAt(keys, scroll)).toBeCloseTo(stop, 6)
    expect(stopAt(keys, -500)).toBe(-1)
    expect(stopAt(keys, 9000)).toBe(2)
  })

  test('never flies backwards on a forward scroll', () => {
    let previous = Number.NEGATIVE_INFINITY
    for (let scroll = 0; scroll <= 3000; scroll += 10) {
      const stop = stopAt(keys, scroll)
      expect(stop).toBeGreaterThanOrEqual(previous - 1e-9)
      previous = stop
    }
  })

  test('plays most of a story while its text is pinned', () => {
    expect(storyAt(0.4, 1)).toBe(0)
    expect(storyAt(0.88, 1)).toBeCloseTo(0.2)
    expect(storyAt(1.12, 1)).toBeCloseTo(0.9)
    expect(storyAt(1.6, 1)).toBeCloseTo(1)
  })
})
