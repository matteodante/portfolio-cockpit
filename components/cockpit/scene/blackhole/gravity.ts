import {
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  dot,
  Fn,
  length,
  max,
  modelPosition,
  modelWorldMatrixInverse,
  positionWorld,
  smoothstep,
  vec4,
} from 'three/tsl'
import {
  HORIZON,
  LENS_STRENGTH,
  SHADOW_RADIUS,
} from '@/components/cockpit/scene/blackhole/blackhole-config'

// Finite-distance thin lens in the plane normal to the eye–hole axis.
// Use both roots of b'² - b b' - 2 Rs D_ls D_l / D_s = 0.
// Soften the caustic inside the shadow to keep adjacent vertices connected.
// The ray is independent of the camera's orientation, FOV and viewport.
// positionWorld includes instance transforms. Surface noise and collision
// geometry stay in their original coordinates.
function imageOf(point: typeof positionWorld, secondary = false) {
  const d = max(length(cameraPosition), 0.001)
  const axis = cameraPosition.negate().div(d)
  const relative = point.sub(cameraPosition)
  const along = dot(relative, axis)
  const offset = relative.sub(axis.mul(along))
  const z = max(along, 1)
  const projected = offset.mul(d.div(z))
  const impactSq = dot(projected, projected)
  const behind = along.sub(d)
  const source = behind
    .add(
      behind
        .mul(behind)
        .add(HORIZON ** 2)
        .sqrt()
    )
    .mul(0.5)
  const einsteinSq = d
    .mul(HORIZON * LENS_STRENGTH)
    .mul(source)
    .div(z)
  const stretch = einsteinSq
    .mul(4)
    .div(impactSq.add((SHADOW_RADIUS * 0.29) ** 2))
    .add(1)
    .sqrt()
    .sub(1)
    .mul(0.5)
    .mul(smoothstep(14, 33, along))
    .mul(smoothstep(48 ** 2, 112 ** 2, impactSq).oneMinus())
  if (secondary) {
    // The negative root reverses angular parity. Behind the lens it
    // produces a smaller arc opposite the primary, toward the inner rim.
    return cameraPosition
      .add(axis.mul(along))
      .sub(offset.mul(stretch).mul(smoothstep(0, HORIZON, behind)))
  }
  return point.add(offset.mul(stretch))
}

export const gravityVertex = Fn(() =>
  cameraProjectionMatrix
    .mul(cameraViewMatrix)
    .mul(vec4(imageOf(positionWorld), 1))
)()

export const counterImageVertex = Fn(() =>
  cameraProjectionMatrix
    .mul(cameraViewMatrix)
    .mul(vec4(imageOf(positionWorld, true), 1))
)()

// Deflect the anchor in the same way, keeping the lettering readable.
export const labelAnchor = Fn(
  () => modelWorldMatrixInverse.mul(vec4(imageOf(modelPosition), 1)).xyz
)()
