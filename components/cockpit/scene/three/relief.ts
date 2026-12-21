import {
  abs,
  cross,
  dFdx,
  dFdy,
  dot,
  length,
  max,
  normalize,
  normalView,
  positionView,
  sign,
} from 'three/tsl'
import type * as THREE from 'three/webgpu'

// Reconstruct the bump normal from screen-space gradients of the same
// field that colors the rock. This keeps craters and fissures aligned.
export function relief(height: THREE.Node<'float'>) {
  const dx = dFdx(positionView)
  const dy = dFdy(positionView)
  const s = cross(dy, normalView)
  const t = cross(normalView, dx)
  const determinant = dot(dx, s)
  // Preserve the sign across mirrored images and both renderer backends.
  // Limit grazing gradients so a subpixel ridge cannot flip the normal.
  const slope = s
    .mul(dFdx(height))
    .add(t.mul(dFdy(height)))
    .mul(sign(determinant))
    .div(max(0.000001, abs(determinant)))
  return normalize(normalView.sub(slope.div(max(1, length(slope).mul(0.45)))))
}
