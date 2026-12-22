/** The scroll position (px) at which the flight reaches a point (stop index). */
export type FlightKey = readonly [scroll: number, stop: number]

/**
 * Monotone cubic interpolation (Fritsch–Carlson). The camera slows down inside
 * a stop and never travels backwards while the page moves forward.
 */
export function stopAt(keys: readonly FlightKey[], scroll: number) {
  const first = keys[0]
  const last = keys.at(-1)
  if (!(first && last)) return 0
  if (scroll <= first[0]) return first[1]
  if (scroll >= last[0]) return last[1]
  const slope = (i: number) => {
    const a = keys[i]
    const b = keys[i + 1]
    if (!(a && b)) return 0
    return (b[1] - a[1]) / Math.max(1, b[0] - a[0])
  }
  const tangent = (i: number) => {
    if (i === 0 || i === keys.length - 1) return 0
    const before = slope(i - 1)
    const after = slope(i)
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
  }
  let i = 0
  while (i < keys.length - 2 && scroll > (keys[i + 1]?.[0] ?? 0)) i++
  const a = keys[i] ?? first
  const b = keys[i + 1] ?? last
  const width = Math.max(1, b[0] - a[0])
  const t = (scroll - a[0]) / width
  const t2 = t * t
  const t3 = t2 * t
  return (
    a[1] * (2 * t3 - 3 * t2 + 1) +
    b[1] * (3 * t2 - 2 * t3) +
    tangent(i) * width * (t3 - 2 * t2 + t) +
    tangent(i + 1) * width * (t3 - t2)
  )
}

/** Half of a stop's range is spent with its text pinned on screen. */
export const DWELL = 0.12

/** How far the little story of one exhibit has played, 0–1. */
export function storyAt(stop: number, index: number) {
  const distance = stop - index
  const clamp = (value: number) => Math.max(0, Math.min(1, value))
  return (
    0.2 * clamp((distance + 0.5) / (0.5 - DWELL)) +
    0.7 * clamp((distance + DWELL) / (2 * DWELL)) +
    0.1 * clamp((distance - DWELL) / 0.3)
  )
}
