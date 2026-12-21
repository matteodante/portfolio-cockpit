import * as THREE from 'three/webgpu'
import {
  CAM_BACK_FLY,
  CAM_BACK_LANDED,
  CAM_HEIGHT_FLY,
  CAM_HEIGHT_LANDED,
  CAM_LOOK_OFFSET,
  CAM_POS_LERP_FLY,
  CAM_POS_LERP_LANDED,
  CAM_UP_LERP,
} from '@/components/cockpit/scene/camera/camera-constants'
import type { OrbitCamera } from '@/components/cockpit/scene/camera/orbit-camera'
import { EJECTION_DURATION } from '@/components/cockpit/scene/player/player-constants'
import { ejectionLift } from '@/components/cockpit/scene/player/player-physics'
import type { PlanetEntry } from '@/components/cockpit/scene/three/planets'
import type { PlayerPhase } from '@/lib/types/player'

const WORLD_UP = new THREE.Vector3(0, 1, 0)

// Reused scratch vectors.
const _target = new THREE.Vector3()
const _up = new THREE.Vector3()
const _look = new THREE.Vector3()

type FollowParams = {
  camera: THREE.PerspectiveCamera
  position: THREE.Vector3
  forward: THREE.Vector3
  up: THREE.Vector3
  phase: PlayerPhase
  ground?: number
  dt: number
  previousPosition?: THREE.Vector3
  snap?: boolean
  aboard?: boolean
  ejection?: number | undefined
  reducedMotion?: boolean
  orbit?: OrbitCamera
  moving?: boolean
  planets?: readonly PlanetEntry[]
}

/**
 * Third-person follow rig: camera sits behind + above the player, smoothly
 * interpolated, with its `up` vector blending to the player's up so the
 * image stays upright during land/takeoff transitions.
 */
export function updateFollowCamera({
  camera,
  position,
  forward,
  up,
  phase,
  ground = Number(phase === 'landed'),
  dt,
  previousPosition,
  snap,
  aboard,
  ejection,
  reducedMotion,
  orbit,
  moving,
  planets,
}: FollowParams): void {
  orbit?.restore(camera)
  let height = THREE.MathUtils.lerp(CAM_HEIGHT_FLY, CAM_HEIGHT_LANDED, ground)
  let back = THREE.MathUtils.lerp(CAM_BACK_FLY, CAM_BACK_LANDED, ground)
  if (aboard) {
    height = 5
    back = camera.aspect < 0.8 ? 13 : 10.8
  }
  // On narrow screens leave room for the stationary ship to one side of
  // the flight path. Keep the closer camera during the windshield tumble.
  if (!aboard && camera.aspect < 0.6) {
    const wide =
      THREE.MathUtils.clamp(8.4 / camera.aspect - 14, 0, 5) * (1 - ground)
    const extra =
      ejection === undefined
        ? wide
        : wide * THREE.MathUtils.smoothstep(ejection, 1, EJECTION_DURATION)
    back += extra
    height += extra * 0.28
  }
  // Briefly keep the hull and the glass in frame. Move in on the
  // tumbling pilot as soon as the suit has cleared the bow.
  const elapsed = ejection ?? 0
  const lift =
    ejection === undefined || reducedMotion ? 0 : ejectionLift(elapsed)
  const crash =
    ejection === undefined
      ? 0
      : 1 - THREE.MathUtils.smoothstep(elapsed, 0.12, 0.76)
  const shoulder = reducedMotion
    ? 0
    : crash * THREE.MathUtils.smoothstep(elapsed, 0, 0.24)
  height += 2.4 * crash + 0.84 * lift
  back += crash * (camera.aspect < 0.8 ? 7 : 4.8)
  const posLerp = THREE.MathUtils.lerp(
    CAM_POS_LERP_FLY,
    CAM_POS_LERP_LANDED,
    ground
  )

  _target
    .copy(position)
    .addScaledVector(up, height)
    .addScaledVector(forward, -back)
    .addScaledVector(_look.crossVectors(up, forward), shoulder * 2.6)
  // Track translation exactly. A spring on absolute position can put the
  // camera in front of a reversing pilot, flipping the view through 180°.
  if (previousPosition)
    camera.position.add(_look.subVectors(position, previousPosition))
  camera.position.lerp(
    _target,
    snap
      ? 1
      : 1 - (1 - posLerp - (ejection === undefined ? 0 : 0.077)) ** (dt * 60)
  )

  _up
    .copy(camera.up)
    .lerp(up, snap ? 1 : 1 - (1 - CAM_UP_LERP) ** (dt * 60))
    .normalize()
  camera.up.copy(_up.lengthSq() > 0.0001 ? _up : WORLD_UP)

  _look
    .copy(position)
    .addScaledVector(
      up,
      aboard ? 1.65 : CAM_LOOK_OFFSET - 1.1 * ground + 0.78 * lift
    )
  orbit?.apply(
    camera,
    _look,
    dt,
    !!moving,
    ground > 0,
    !!reducedMotion,
    planets
  )
  camera.lookAt(_look)
}
