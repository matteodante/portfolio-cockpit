import { MathUtils, type PerspectiveCamera, Vector3 } from 'three/webgpu'
import type { PlanetEntry } from '@/components/cockpit/scene/three/planets'

// Apply a view-only rotation on top of the follow rig. Keep its unrotated
// position so recentering even half a turn travels around, never through,
// the pilot. Angles survive pointer-up until a movement command.
export function createOrbitCamera() {
  const follow = new Vector3()
  const offset = new Vector3()
  const toPlanet = new Vector3()
  let yaw = 0
  let pitch = 0
  let recenterTime = 0
  let fromYaw = 0
  let fromPitch = 0
  let duration = 0
  let applied = false

  return {
    drag(dx: number, dy: number) {
      yaw =
        MathUtils.euclideanModulo(yaw - dx * 0.006 + Math.PI, 2 * Math.PI) -
        Math.PI
      pitch = MathUtils.clamp(pitch + dy * 0.005, -1.32, 0.91)
      duration = 0
    },
    reset() {
      yaw = pitch = 0
      duration = 0
    },
    restore(camera: PerspectiveCamera) {
      if (applied) camera.position.copy(follow)
      applied = false
    },
    apply(
      camera: PerspectiveCamera,
      pivot: Vector3,
      dt: number,
      moving: boolean,
      grounded: boolean,
      reduced: boolean,
      planets?: readonly PlanetEntry[]
    ) {
      if (moving && !duration && (yaw || pitch)) {
        fromYaw = yaw
        fromPitch = pitch
        recenterTime = 0
        duration = 0.22 + (0.32 * Math.hypot(yaw, pitch)) / Math.PI
      }
      if (duration) {
        recenterTime += dt
        const remaining = reduced
          ? 0
          : 1 - MathUtils.smoothstep(recenterTime, 0, duration)
        yaw = fromYaw * remaining
        pitch = fromPitch * remaining
        if (!remaining) duration = 0
      }
      if (!(yaw || pitch || planets?.length)) return
      follow.copy(camera.position)
      applied = true
      const up = camera.up
      offset.subVectors(follow, pivot)
      const radius = offset.length()
      const height = offset.dot(up)
      offset.addScaledVector(up, -height)
      const elevation = Math.atan2(height, offset.length())
      if (pitch)
        pitch = MathUtils.clamp(
          pitch,
          (grounded ? 0.08 : -1.14) - elevation,
          1.31 - elevation
        )
      const angle = elevation + pitch
      offset
        .normalize()
        .applyAxisAngle(up, yaw)
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(up, Math.sin(angle))
      // Stop an orbit at the near surface, e.g. when inspecting a planet
      // from just above its atmosphere.
      let range = radius
      if (planets)
        for (const planet of planets) {
          toPlanet.subVectors(planet.group.position, pivot)
          const along = toPlanet.dot(offset)
          if (along <= 0) continue
          const safe = planet.data.radius + 0.36
          const missSq = Math.max(0, toPlanet.lengthSq() - along * along)
          if (missSq >= (safe + 1) ** 2) continue
          // Start shortening the arm before tangency, otherwise its length
          // jumps from the full boom to the tangent point in a single frame.
          const contact = along - Math.sqrt(Math.max(0, safe * safe - missSq))
          const ease = MathUtils.smoothstep(
            missSq,
            safe * safe,
            (safe + 1) ** 2
          )
          range = Math.min(
            range,
            MathUtils.lerp(Math.max(0.55, contact), radius, ease)
          )
        }
      if (range < radius || yaw || pitch)
        camera.position.copy(pivot).addScaledVector(offset, range)
    },
    get active() {
      return !!(yaw || pitch)
    },
  }
}

export type OrbitCamera = ReturnType<typeof createOrbitCamera>
