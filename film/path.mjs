// The camera of the birth of the ship, sampled every quarter of a frame. Blender and the game read the same file, so their pictures line up.
import fs from 'node:fs'
import { out } from './lib.mjs'
/** Natural cubic spline through [t, ...values]; the speed has no corners. */
export function spline(keys) {
  const n = keys.length,
    x = keys.map((k) => k[0]),
    dims = keys[0].length - 1
  const ms = Array.from({ length: dims }, (_, d) => {
    const y = keys.map((k) => k[d + 1]),
      a = Array(n).fill(0),
      b = Array(n).fill(1),
      c = Array(n).fill(0),
      r = Array(n).fill(0)
    for (let i = 1; i < n - 1; i++) {
      a[i] = x[i] - x[i - 1]
      b[i] = 2 * (x[i + 1] - x[i - 1])
      c[i] = x[i + 1] - x[i]
      r[i] = 6 * ((y[i + 1] - y[i]) / c[i] - (y[i] - y[i - 1]) / a[i])
    }
    for (let i = 1; i < n; i++) {
      const w = a[i] / b[i - 1]
      b[i] -= w * c[i - 1]
      r[i] -= w * r[i - 1]
    }
    const m = Array(n).fill(0)
    m[n - 1] = r[n - 1] / b[n - 1]
    for (let i = n - 2; i >= 0; i--) m[i] = (r[i] - c[i] * m[i + 1]) / b[i]
    return m
  })
  return (t) => {
    t = Math.max(x[0], Math.min(x[n - 1], t))
    let i = 0
    while (i < n - 2 && t > x[i + 1]) i++
    const h = x[i + 1] - x[i],
      A = (x[i + 1] - t) / h,
      B = 1 - A
    return ms.map(
      (m, d) =>
        A * keys[i][d + 1] +
        B * keys[i + 1][d + 1] +
        (((A ** 3 - A) * m[i] + (B ** 3 - B) * m[i + 1]) * h * h) / 6
    )
  }
}
export const SHIP = { at: [0, 0, -60], forward: [0.5, 0, 0.866] }
//        t   azimuth dist height  look x y z   fov
const cam = spline([
  [0, 52, 5.6, 0.2, 0.75, 0.55, 1.5, 34],
  [2.2, 84, 7.6, 1.2, 0.3, 0.45, 0.6, 34],
  [4.2, 124, 9.2, 1.9, 0, 0.4, 0, 34],
  [6, 162, 10.4, 1.6, 0, 0.5, 0, 34],
  [7.6, 181, 13.5, 1.0, 0, 0.7, 0, 34],
  [10, 186, 24, 0.6, 0, 0.6, 0, 34],
])
export const DURATION = 10
if (import.meta.main) {
  const frames = []
  for (let i = 0; i <= DURATION * 240; i++) {
    const [az, d, h, x, y, z, fov] = cam(i / 240),
      a = (az * Math.PI) / 180,
      [X, Y, Z] = SHIP.at
    frames.push(
      [
        X + d * Math.sin(a),
        Y + h,
        Z + d * Math.cos(a),
        X + x,
        Y + y,
        Z + z,
        fov,
      ].map((v) => +v.toFixed(5))
    )
  }
  fs.writeFileSync(
    out('birth.json'),
    JSON.stringify({ rate: 240, ship: SHIP, frames })
  )
}
