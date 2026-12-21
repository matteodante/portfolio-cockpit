import * as THREE from 'three/webgpu'

// A small periodic 3D lattice shared by every material. RGBA encodes value
// noise, nearest feature distance, distance to a cell edge and a cell seed.
// This is independent of the planet layouts, palettes and shader time.
export function createPlanetNoise() {
  const count = 6
  const side = count * 8
  let seed = 1209
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const sites = Float32Array.from(
    { length: count ** 3 * 4 },
    () => 0.12 + 0.76 * random()
  )
  const values = new Uint8Array(side ** 3 * 4)
  const cellOf = (n: number) => (n + count) % count
  let i = 0
  for (let zi = 0; zi < side; zi++) {
    const z = (zi + 0.5) / 8
    const gz = zi >> 3
    for (let yi = 0; yi < side; yi++) {
      const y = (yi + 0.5) / 8
      const gy = yi >> 3
      for (let xi = 0; xi < side; xi++) {
        const x = (xi + 0.5) / 8
        const gx = xi >> 3
        let first = 100
        let second = 100
        let id = 0
        for (let k = gz - 1; k <= gz + 1; k++) {
          const row = cellOf(k) * count
          for (let j = gy - 1; j <= gy + 1; j++) {
            const start = (row + cellOf(j)) * count
            for (let l = gx - 1; l <= gx + 1; l++) {
              const n = (start + cellOf(l)) * 4
              const dx = l + sites[n]! - x
              const dy = j + sites[n + 1]! - y
              const dz = k + sites[n + 2]! - z
              const d = dx * dx + dy * dy + dz * dz
              if (d < first) {
                second = first
                first = d
                id = n
              } else if (d < second) second = d
            }
          }
        }
        const nearest = Math.sqrt(first)
        const base = 4 * i
        values[base] = random() * 255
        values[base + 1] = Math.min(255, nearest * 255)
        values[base + 2] = Math.min(255, (Math.sqrt(second) - nearest) * 340)
        values[base + 3] = sites[id + 3]! * 255
        i++
      }
    }
  }
  const volume = new THREE.Data3DTexture(values, side, side, side)
  volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping
  volume.minFilter = volume.magFilter = THREE.LinearFilter
  volume.needsUpdate = true
  return volume
}
