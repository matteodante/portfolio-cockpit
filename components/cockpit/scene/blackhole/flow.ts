import * as THREE from 'three/webgpu'
import {
  DISK_AXIS,
  DISK_INNER,
  DISK_OUTER,
  DISK_SPEED,
  HORIZON,
} from '@/components/cockpit/scene/blackhole/blackhole-config'

const inner = HORIZON * DISK_INNER
const outer = HORIZON * DISK_OUTER
const axis = new THREE.Vector3(...DISK_AXIS).normalize()

// Smoothed envelope of the same tilted, flared disk as the shader. Ignore
// individual bright filaments here so steering stays stable across frames.
export function gasDensity(position: THREE.Vector3) {
  const height = position.dot(axis)
  const r = Math.sqrt(Math.max(0, position.lengthSq() - height * height))
  if (r <= inner || r >= outer) return 0
  const z = height / (0.066 * r + 0.19 * HORIZON)
  return (
    THREE.MathUtils.smoothstep(r, inner, inner + HORIZON) *
    (1 - THREE.MathUtils.smoothstep(r, outer * 0.6, outer)) *
    Math.exp(-0.74 * z * z)
  )
}

// The positive angle of the shader's orbital frame is about -axis.
export function gasVelocity(p: THREE.Vector3, out: THREE.Vector3) {
  return out
    .crossVectors(p, axis)
    .multiplyScalar(DISK_SPEED * (inner / Math.max(inner, p.length())) ** 1.5)
}

// Signed density perturbation in world space. A moving body clears a
// channel through the gas and compresses a bow at its leading edge.
// One trilinear read per step covers all bodies, including lensed images.
const SIZE = 80
const HEIGHT = 24
const CELL = 1.5
export const WAKE_EXTENT = [SIZE * CELL, HEIGHT * CELL, SIZE * CELL] as const
const NEUTRAL = 128
export function createGasWakes() {
  const cells = new Uint8Array(SIZE * HEIGHT * SIZE).fill(NEUTRAL)
  const texture = new THREE.Data3DTexture(cells, SIZE, HEIGHT, SIZE)
  texture.format = THREE.RedFormat
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  const relative = new THREE.Vector3()
  let dirty = false
  let dirtyX0 = SIZE
  let dirtyX1 = -1
  let dirtyY0 = HEIGHT
  let dirtyY1 = -1
  let dirtyZ0 = SIZE
  let dirtyZ1 = -1
  const boundsMin = new THREE.Vector3(1e9, 1e9, 1e9)
  const boundsMax = new THREE.Vector3(-1e9, -1e9, -1e9)
  const syncBounds = () => {
    if (!dirty) {
      boundsMin.set(1e9, 1e9, 1e9)
      boundsMax.set(-1e9, -1e9, -1e9)
      return
    }
    // Pad by 1.5 cells in world space so trilinear sampling near the boundary
    // transitions seamlessly back to neutral without skipping active texels.
    boundsMin.set(
      (dirtyX0 - 1.5 - SIZE / 2 + 0.5) * CELL,
      (dirtyY0 - 1.5 - HEIGHT / 2 + 0.5) * CELL,
      (dirtyZ0 - 1.5 - SIZE / 2 + 0.5) * CELL
    )
    boundsMax.set(
      (dirtyX1 + 1.5 - SIZE / 2 + 0.5) * CELL,
      (dirtyY1 + 1.5 - HEIGHT / 2 + 0.5) * CELL,
      (dirtyZ1 + 1.5 - SIZE / 2 + 0.5) * CELL
    )
  }
  function disturb(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    radius: number
  ) {
    const density = gasDensity(position)
    if (density < 0.015) return
    gasVelocity(position, relative).negate().add(velocity)
    const speed = relative.length()
    const strength = Math.sqrt(density) * Math.min(1, speed / 8)
    if (!strength) return
    relative.divideScalar(speed)
    const width = (radius + 1.05) / CELL
    const invWidthSq = 1 / (width * width)
    const tail = Math.min(8, speed * 0.27) / CELL
    const pad = width * 1.6
    const cx = position.x / CELL + SIZE / 2 - 0.5
    const cy = position.y / CELL + HEIGHT / 2 - 0.5
    const cz = position.z / CELL + SIZE / 2 - 0.5
    const tx = cx - tail * relative.x
    const ty = cy - tail * relative.y
    const tz = cz - tail * relative.z
    const x0 = Math.max(1, Math.ceil(Math.min(cx, tx) - pad))
    const x1 = Math.min(SIZE - 2, Math.floor(Math.max(cx, tx) + pad))
    const y0 = Math.max(1, Math.ceil(Math.min(cy, ty) - pad))
    const y1 = Math.min(HEIGHT - 2, Math.floor(Math.max(cy, ty) + pad))
    const z0 = Math.max(1, Math.ceil(Math.min(cz, tz) - pad))
    const z1 = Math.min(SIZE - 2, Math.floor(Math.max(cz, tz) + pad))
    if (x0 > x1 || y0 > y1 || z0 > z1) return
    const rx = relative.x
    const ry = relative.y
    const rz = relative.z
    const invTail = 1 / (tail + 1)
    let wrote = false
    for (let z = z0; z <= z1; z++) {
      const dz = z - cz
      const dzSq = dz * dz
      const zBase = z * HEIGHT
      for (let y = y0; y <= y1; y++) {
        const dy = y - cy
        const dyzSq = dy * dy + dzSq
        const dyzDot = dy * ry + dz * rz
        const rowBase = SIZE * (y + zBase)
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx
          const along = dx * rx + dyzDot
          const sideSq = dx * dx + dyzSq - along * along
          const behind = THREE.MathUtils.clamp(-along, 0, tail)
          const sum = along + behind
          const r = (sideSq + sum * sum) * invWidthSq
          if (r >= 2.56) continue
          const edge = Math.max(0, 1 - 1.85 * Math.abs(r - 1))
          const cavity = Math.max(0, 1 - r)
          const wake = edge * (along > 0 ? 1 : 0.32) - cavity
          const index = rowBase + x
          const prev = cells[index]!
          const delta = 127 * strength * wake * (1 - behind * invTail)
          const next = THREE.MathUtils.clamp(Math.round(prev + delta), 1, 255)
          if (next === prev) continue
          cells[index] = next
          wrote = true
        }
      }
    }
    if (!wrote) return
    if (x0 < dirtyX0) dirtyX0 = x0
    if (x1 > dirtyX1) dirtyX1 = x1
    if (y0 < dirtyY0) dirtyY0 = y0
    if (y1 > dirtyY1) dirtyY1 = y1
    if (z0 < dirtyZ0) dirtyZ0 = z0
    if (z1 > dirtyZ1) dirtyZ1 = z1
    if (!dirty) {
      dirty = true
      texture.needsUpdate = true
    }
    syncBounds()
  }
  return {
    texture,
    boundsMin,
    boundsMax,
    clear() {
      if (!dirty) return
      dirty = false
      for (let z = dirtyZ0; z <= dirtyZ1; z++) {
        const zBase = z * HEIGHT
        for (let y = dirtyY0; y <= dirtyY1; y++) {
          const start = SIZE * (y + zBase) + dirtyX0
          cells.fill(NEUTRAL, start, start + (dirtyX1 - dirtyX0 + 1))
        }
      }
      dirtyX0 = SIZE
      dirtyX1 = -1
      dirtyY0 = HEIGHT
      dirtyY1 = -1
      dirtyZ0 = SIZE
      dirtyZ1 = -1
      syncBounds()
      texture.needsUpdate = true
    },
    disturb,
  }
}
