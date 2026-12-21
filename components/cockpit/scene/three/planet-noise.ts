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
  for (let i = 0; i < side ** 3; i++) {
    const x = ((i % side) + 0.5) / 8
    const y = ((Math.floor(i / side) % side) + 0.5) / 8
    const z = (Math.floor(i / (side * side)) + 0.5) / 8
    let first = 100
    let second = 100
    let id = 0
    for (let k = Math.floor(z) - 1; k <= Math.floor(z) + 1; k++) {
      const row = ((k + count) % count) * count
      for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
        const start = (row + ((j + count) % count)) * count
        for (let l = Math.floor(x) - 1; l <= Math.floor(x) + 1; l++) {
          const n = (start + ((l + count) % count)) * 4
          const d =
            (l + sites[n]! - x) ** 2 +
            (j + sites[n + 1]! - y) ** 2 +
            (k + sites[n + 2]! - z) ** 2
          if (d < first) {
            second = first
            first = d
            id = n
          } else if (d < second) second = d
        }
      }
    }
    const nearest = Math.sqrt(first)
    values[4 * i] = random() * 255
    values[4 * i + 1] = Math.min(255, nearest * 255)
    values[4 * i + 2] = Math.min(255, (Math.sqrt(second) - nearest) * 340)
    values[4 * i + 3] = sites[id + 3]! * 255
  }
  const volume = new THREE.Data3DTexture(values, side, side, side)
  volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping
  volume.minFilter = volume.magFilter = THREE.LinearFilter
  volume.needsUpdate = true
  return volume
}
