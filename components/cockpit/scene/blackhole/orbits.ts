import * as THREE from 'three/webgpu'
import { CRITICAL_IMPACT } from '@/components/cockpit/scene/blackhole/blackhole-config'

// The signed square root puts most samples near the critical orbit.
// q in [-1, 2] covers impact parameters from 0 to 5 shadow radii.
export const IMPACT_STEPS = 192
export const ANGLE_STEPS = 512
export const ANGLE_LIMIT = 3 * Math.PI
const WIDTH = IMPACT_STEPS * 3 + 1
const HEIGHT = ANGLE_STEPS + 1
const STEP = ANGLE_LIMIT / ANGLE_STEPS

// Schwarzschild null geodesic in the ray plane, u = Rs / radius.
// See Bruneton (2020), §3, https://arxiv.org/abs/2010.08735.
// Integrate once per impact parameter instead of stepping every pixel.
function acceleration(u: number) {
  return u * (1.5 * u - 1)
}

export function createOrbitTable() {
  const data = new Uint16Array(WIDTH * HEIGHT * 2)
  const half = THREE.DataUtils.toHalfFloat
  const angles = new Float64Array(HEIGHT)
  for (let x = 0; x < WIDTH; x++) {
    const q = x / IMPACT_STEPS - 1
    const impact = CRITICAL_IMPACT * (1 + q * Math.abs(q))
    let u = 0
    let speed = 1 / Math.max(impact, 0.0001)
    let peak = 0
    // Red stores u(phi) from infinity until capture or escape. Hold the
    // terminal value so sampling beyond the ray cannot produce another disk.
    for (let i = 1; i < HEIGHT; i++) {
      if (u < 1 && (i === 1 || u > 0)) {
        const a = acceleration(u)
        const v2 = speed + 0.5 * STEP * a
        const b = acceleration(u + 0.5 * STEP * speed)
        const v3 = speed + 0.5 * STEP * b
        const c = acceleration(u + 0.5 * STEP * v2)
        const v4 = speed + STEP * c
        const d = acceleration(u + STEP * v3)
        u = THREE.MathUtils.clamp(
          u + (STEP / 6) * (speed + 2 * (v2 + v3) + v4),
          0,
          1
        )
        speed += (STEP / 6) * (a + 2 * (b + c) + d)
        // Invert the local viewing angle, not u. At tangency du/dφ
        // vanishes, so interpolating by radius made the disk kink as
        // the camera turned. For escaping rays cos(α) = b du/dφ. For
        // captured rays normalize at the photon sphere (u = 2/3).
        if (peak === i - 1 && angles[peak]! < 1) {
          const cosine =
            impact > CRITICAL_IMPACT
              ? impact * speed
              : (1 - 1.5 * u) * Math.sqrt(1 + 3 * u)
          angles[i] =
            Math.acos(THREE.MathUtils.clamp(cosine, -1, 1)) * (2 / Math.PI)
          peak = i
        }
      }
      data[2 * (i * WIDTH + x)] = half(u)
    }
    // Green stores φ on the inbound branch for α from 0 to π/2.
    let j = 1
    for (let i = 1; i < HEIGHT; i++) {
      const target = i / ANGLE_STEPS
      while (j < peak && angles[j]! < target) j++
      const lo = angles[j - 1]!
      const fraction = Math.min(
        1,
        (target - lo) / Math.max(1e-12, angles[j]! - lo)
      )
      data[2 * (i * WIDTH + x) + 1] = half((j - 1 + fraction) * STEP)
    }
  }
  const table = new THREE.DataTexture(
    data,
    WIDTH,
    HEIGHT,
    THREE.RGFormat,
    THREE.HalfFloatType
  )
  table.minFilter = table.magFilter = THREE.LinearFilter
  table.needsUpdate = true
  return table
}
