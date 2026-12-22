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
  const points = doll.points.map((p) => p.clone())
  // The final particle is the hidden backpack, not a grab target.
  const projected = points.slice(0, -1).map(() => new THREE.Vector2())
  const center = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const frame = new THREE.Quaternion()
  const view = new THREE.Quaternion()
  const inverse = new THREE.Quaternion()
  const angles = new THREE.Euler()
  const target = new THREE.Vector3()
  const delta = new THREE.Vector3()
  const pull = new THREE.Vector3()
  const pointer = new THREE.Vector2()
  const origin = new THREE.Vector2()
  const grip = new THREE.Vector3()
  const local = new THREE.Vector2()
  const impulse = new THREE.Vector3()
  let tapped = -1
  let pulse = 0
  const brush = new THREE.Vector2()
  let selected = -1
  let tracking = false
  let pixels = 0
  let elapsed = 0
  let remainder = 0
  let release = 0

  function nearest(point: THREE.Vector2) {
    let best = -1
    let distance = Number.POSITIVE_INFINITY
    if (!pixels) return best
    // Use the moving joints rather than a fixed rectangle around the model.
    for (let i = 0; i < projected.length; i++) {
      const d = projected[i]!.distanceToSquared(point)
      const radius = Math.max(22, pixels * (i < 3 ? 0.18 : 0.105))
      if (d < radius * radius && d < distance) {
        best = i
        distance = d
      }
    }
    return best
  }

  function step() {
    const t = doll.age
    if (selected >= 0) {
      pull
        .set(pointer.x - origin.x, origin.y - pointer.y, 0)
        .multiplyScalar(2.22 / pixels)
        .clampLength(0, 1.45)
        .applyQuaternion(inverse)
        .add(grip)
    }
    const hit =
      tracking && selected < 0 && brush.lengthSq() > 0 ? nearest(pointer) : -1
    const hand = local.x < 0 ? 5 : 8
    for (let i = 0; i < anchors.length; i++) {
      const p = doll.points[i]!
      const previous = doll.previous[i]!
      target.copy(anchors[i]!)
      if (i === 5 || i === 8 || i === 11 || i === 14) {
        target.x += 0.095 * Math.sin(0.69 * t + i)
        target.y += 0.13 * Math.sin(0.83 * t + 2 * i)
        target.z += 0.14 * Math.cos(0.58 * t + i)
        if (i === hand && selected < 0) {
          target.x += local.x * 0.26
          target.y += local.y * 0.36
        }
      }
      // Verlet velocity is position - previous. Only the grabbed joint gets
      // the strong spring. The game's constraints pull the other limbs along.
      previous
        .lerp(p, selected < 0 ? 0.054 : 0.079)
        .addScaledVector(
          delta.subVectors(p, target),
          selected < 0 ? 0.0032 : 0.0018
        )
      if (i === selected) {
        previous.addScaledVector(
          delta.subVectors(p, pull).clampLength(0, 0.68),
          0.115
        )
      } else if (i === hit) {
        delta
          .set(brush.x, -brush.y, 0)
          .multiplyScalar(2.22 / pixels)
          .clampLength(0, 0.085)
          .applyQuaternion(inverse)
        previous.addScaledVector(delta, -0.66)
      }
    }
    brush.set(0, 0)
    if (pulse > 0) {
      // Spread contact across six ticks to avoid a single-frame kick.
      const force = Math.sin((Math.PI * pulse) / 7) * 0.22
      doll.previous[tapped]!.addScaledVector(impulse, -force)
      doll.previous[1]!.addScaledVector(impulse, -force * 0.38)
      pulse--
    }
    doll.step(STEP)
  }
  for (let i = 0; i < 30; i++) step()

  return {
    doll,
    points,
    center,
    rotation,
    frame,
    local,
    weight: 1,
    get time() {
      return elapsed
    },
    grab(point: THREE.Vector2) {
      selected = nearest(point)
      if (selected < 0) return false
      tracking = true
      origin.copy(point)
      pointer.copy(point)
      pulse = 0
      grip.copy(doll.points[selected]!)
      brush.set(0, 0)
      return true
    },
    move(point: THREE.Vector2) {
      if (tracking && selected < 0) brush.sub(pointer).add(point)
      tracking = true
      pointer.copy(point)
      return selected >= 0 || nearest(point) >= 0
    },
    poke() {
      if (selected < 0) return
      const side = pointer.x < projected[0]!.x ? 1 : -1
      // A tap pushes the selected part back and off axis. No scripted spin.
      tapped = selected
      pulse = 6
      impulse.set(side * 0.24, 0.12, -0.22).applyQuaternion(inverse)
    },
    leave() {
      selected = -1
      tracking = false
      brush.set(0, 0)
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
      const narrow = isHomePortrait(width, height)
      const short = THREE.MathUtils.smoothstep(height, 550, 810)
      const clearance = THREE.MathUtils.smoothstep(height, 350, 820)
      const scale = narrow
        ? Math.min(0.33 + short * 0.115, camera.aspect * 0.88)
        : Math.min(0.42 + clearance * 0.17, 0.49 * camera.aspect)
      const baseX = (narrow ? 0.515 : 0.705) + 0.011 * Math.sin(elapsed * 0.42)
      const baseY =
        (narrow ? 0.32 + 0.023 * short : 0.51 - clearance * 0.026) +
        0.017 * Math.sin(elapsed * 0.73)
      pixels = scale * height
      const tilt = (narrow ? -0.82 : -0.68) + 0.105 * Math.sin(elapsed * 0.46)
      const gaze = tracking && selected < 0
      const dx = gaze ? (pointer.x - projected[2]!.x) / pixels : 0
      const dy = gaze ? (projected[2]!.y - pointer.y) / pixels : 0
      const cos = Math.cos(tilt)
      const sin = Math.sin(tilt)
      local.x = THREE.MathUtils.damp(
        local.x,
        Math.tanh((dx * cos + dy * sin) * 2),
        6,
        dt
      )
      local.y = THREE.MathUtils.damp(
        local.y,
        Math.tanh((dy * cos - dx * sin) * 2),
        6,
        dt
      )
      const span = 2.22 / scale
      const depth =
        span / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
      const yaw = -Math.atan2((baseX - 0.5) * span * camera.aspect, depth)
      angles.set(
        0.12 + 0.055 * Math.cos(elapsed * 0.51) - local.y * 0.12,
        yaw - 0.42 + 0.1 * Math.sin(elapsed * 0.37) + local.x * 0.2,
        tilt,
        'YXZ'
      )
      view.setFromEuler(angles)
      inverse.copy(view).invert()

      while (remainder >= STEP) {
        step()
        remainder -= STEP
      }
      // Interpolate the constrained pose between fixed ticks, including on
      // fast displays where several draws can share a single physics step.
      for (let i = 0; i < points.length; i++) {
        points[i]!.lerpVectors(
          doll.previous[i]!,
          doll.points[i]!,
          remainder / STEP
        )
      }
      doll.orientation(frame, points)
      rotation.copy(camera.quaternion).multiply(view).multiply(frame)
      delta.copy(points[0]!).applyQuaternion(view)
      const maxX = narrow ? 0.24 : 0.48
      const maxY = narrow ? 0.18 : 0.38
      center.set(
        (baseX - 0.5) * span * camera.aspect + maxX * Math.tanh(delta.x / maxX),
        (0.5 - baseY) * span + maxY * Math.tanh(delta.y / maxY),
        -depth + 0.2 * Math.tanh(delta.z)
      )
      const focalLength = (height * depth) / span
      for (let i = 0; i < projected.length; i++) {
        delta
          .subVectors(points[i]!, points[0]!)
          .applyQuaternion(view)
          .add(center)
        const k = focalLength / -delta.z
        projected[i]!.set(width * 0.5 + delta.x * k, height * 0.5 - delta.y * k)
      }
      center.applyQuaternion(camera.quaternion).add(camera.position)
    },
  }
}

export type HomeDrift = ReturnType<typeof createHomeDrift>
