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
    if (!dirty) {
      dirty = true
      texture.needsUpdate = true
    }
    relative.divideScalar(speed)
    const width = (radius + 1.05) / CELL
    const tail = Math.min(8, speed * 0.27) / CELL
    const range = Math.ceil(width * 1.65 + tail)
    const cx = position.x / CELL + SIZE / 2 - 0.5
    const cy = position.y / CELL + HEIGHT / 2 - 0.5
    const cz = position.z / CELL + SIZE / 2 - 0.5
    for (
      let z = Math.max(1, Math.ceil(cz - range));
      z < SIZE - 1 && z <= cz + range;
      z++
    )
      for (
        let y = Math.max(1, Math.ceil(cy - range));
        y < HEIGHT - 1 && y <= cy + range;
        y++
      )
        for (
          let x = Math.max(1, Math.ceil(cx - range));
          x < SIZE - 1 && x <= cx + range;
          x++
        ) {
          const dx = x - cx
          const dy = y - cy
          const dz = z - cz
          const along = dx * relative.x + dy * relative.y + dz * relative.z
          const sideSq = dx * dx + dy * dy + dz * dz - along * along
          const behind = THREE.MathUtils.clamp(-along, 0, tail)
          const distanceSq = sideSq + (along + behind) ** 2
          const r = distanceSq / (width * width)
          if (r >= 2.56) continue
          const edge = Math.max(0, 1 - 1.85 * Math.abs(r - 1))
          const cavity = Math.max(0, 1 - r)
          const wake = edge * (along > 0 ? 1 : 0.32) - cavity
          const index = x + SIZE * (y + HEIGHT * z)
          const delta = 127 * strength * wake * (1 - behind / (tail + 1))
          cells[index] = THREE.MathUtils.clamp(
            Math.round(cells[index]! + delta),
            1,
            255
          )
        }
  }
  return {
    texture,
    clear() {
      if (!dirty) return
      dirty = false
      cells.fill(NEUTRAL)
      texture.needsUpdate = true
    },
    disturb,
  }
}
