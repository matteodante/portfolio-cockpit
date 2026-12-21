import * as THREE from 'three/webgpu'
import { Ragdoll } from '@/components/cockpit/scene/player/ragdoll'

export const HOME_LAYER = 2
// Keep the breakpoint paired with the poster sources in HomeCockpitHero.
export const isHomePortrait = (width: number, height: number) =>
  width / Math.max(1, height) < 0.9
const STEP = 1 / 60
const RELEASE = 0.96
const ZERO = new THREE.Vector3()
const IDENTITY = new THREE.Quaternion()

// Start in a loose, asymmetric pose. Directions are in the suit's local
// frame, in the same shoulder/elbow/hip order as the impact solver.
const segments = [
  [3, 4, -0.77, -0.53, 0.12],
  [4, 5, -0.65, -0.28, 0.63],
  [6, 7, 0.52, -0.78, -0.19],
  [7, 8, 0.42, -0.65, 0.57],
  [9, 10, -0.23, -0.61, 0.78],
  [10, 11, -0.13, -0.95, -0.31],
  [12, 13, 0.18, -0.94, 0.18],
  [13, 14, 0.16, -0.82, -0.55],
  [1, 2, -0.06, 1, 0.04],
] as const

export function createHomeDrift() {
  const doll = new Ragdoll(
    ZERO,
    IDENTITY,
    ZERO,
    STEP,
    segments.map(([i, j, x, y, z]) => ({
      i,
      j,
      direction: new THREE.Vector3(x, y, z).normalize(),
    }))
  )
  const anchors = doll.points.map((p) => p.clone())
  const target = new THREE.Vector3()
  const delta = new THREE.Vector3()
  const angles = new THREE.Euler()
  const frame = new THREE.Quaternion()
  const rotation = new THREE.Quaternion()
  const center = new THREE.Vector3()
  let elapsed = 0
  let remainder = 0
  let release = 0

  // Weak springs oppose unbounded tumbling, while the actual joint limits,
  // inertia and self-collisions still come from the flight ragdoll.
  function driftStep() {
    const t = doll.age
    for (let i = 0; i < anchors.length; i++) {
      target.copy(anchors[i]!)
      if (i === 5 || i === 8 || i === 11 || i === 14) {
        target.x += 0.095 * Math.sin(0.69 * t + i)
        target.y += 0.13 * Math.sin(0.83 * t + 2 * i)
        target.z += 0.14 * Math.cos(0.58 * t + i)
      }
      const p = doll.points[i]!
      doll.previous[i]!.lerp(p, 0.081).addScaledVector(
        delta.subVectors(p, target),
        0.0029
      )
    }
    doll.step(STEP, ZERO, ZERO, 0, ZERO)
  }
  for (let i = 0; i < 30; i++) driftStep()

  return {
    doll,
    center,
    rotation,
    frame,
    weight: 1,
    get time() {
      return elapsed
    },
    update(
      camera: THREE.PerspectiveCamera,
      width: number,
      height: number,
      dt: number,
      playing: boolean,
      skip: boolean
    ) {
      if (!playing) release = 0
      else release = skip ? 1 : Math.min(1, release + dt / RELEASE)
      this.weight = 1 - THREE.MathUtils.smootherstep(release, 0, 1)
      if (!this.weight) return
      elapsed += dt
      remainder += dt
      while (remainder >= STEP) {
        driftStep()
        remainder -= STEP
      }

      // Screen space is measured from the top left. Leave the lower-left
      // block clear on desktop, and the bottom third clear on phones.
      const narrow = isHomePortrait(width, height)
      const short = THREE.MathUtils.smoothstep(height, 550, 810)
      const clearance = THREE.MathUtils.smoothstep(height, 350, 820)
      const scale = narrow
        ? Math.min(0.33 + short * 0.115, camera.aspect * 0.88)
        : Math.min(0.42 + clearance * 0.17, 0.49 * camera.aspect)
      const x = (narrow ? 0.515 : 0.705) + 0.011 * Math.sin(elapsed * 0.42)
      const y =
        (narrow ? 0.32 + 0.023 * short : 0.51 - clearance * 0.026) +
        0.017 * Math.sin(elapsed * 0.73)
      const span = 2.22 / scale
      const depth =
        span / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
      center.set((x - 0.5) * span * camera.aspect, (0.5 - y) * span, -depth)
      // Turn the visor toward the viewer rather than the edge of a wide lens.
      const yaw = -Math.atan2(center.x, depth)
      angles.set(
        0.12 + 0.055 * Math.cos(elapsed * 0.51),
        yaw - 0.42 + 0.1 * Math.sin(elapsed * 0.37),
        (narrow ? -0.82 : -0.68) + 0.105 * Math.sin(elapsed * 0.46),
        'YXZ'
      )
      rotation.setFromEuler(angles).premultiply(camera.quaternion)
      center.applyQuaternion(camera.quaternion).add(camera.position)
    },
  }
}

export type HomeDrift = ReturnType<typeof createHomeDrift>
