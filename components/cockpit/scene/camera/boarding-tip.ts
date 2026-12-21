import type {
  Object3D,
  PerspectiveCamera,
  Vector2,
  Vector3,
} from 'three/webgpu'

// Project the top of the roof scanner into the scene's CSS pixels. The
// clickable label stays sharp even when the renderer drops its pixel ratio.
export function projectBoardingTip(
  scanner: Object3D,
  camera: PerspectiveCamera,
  viewport: Vector2,
  point: Vector3
) {
  scanner.localToWorld(point.set(0, 0.3, 0))
  point.applyMatrix4(camera.matrixWorldInverse)
  const depth = -point.z
  if (depth <= camera.near || depth >= camera.far) return false

  point.applyMatrix4(camera.projectionMatrix)
  // On exiting the hatch in portrait, the roof can slip just past the
  // edge while the near side of the hull is still on screen.
  const halfHull = (1.65 * camera.projectionMatrix.elements[0]) / depth
  if (Math.abs(point.x) > 1 + halfHull || Math.abs(point.y) > 1) return false

  const x = (point.x + 1) * 0.5 * viewport.x
  point.x = Math.round(Math.max(54, Math.min(viewport.x - 54, x)))
  point.y = Math.round((1 - point.y) * 0.5 * viewport.y)
  return point.y >= 44
}
