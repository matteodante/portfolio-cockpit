import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { abs, dot, mix, texture, texture3D, uniform, vec3 } from 'three/tsl'
import * as THREE from 'three/webgpu'
import {
  LENS_OUTER,
  SHADOW_RADIUS,
} from '@/components/cockpit/scene/blackhole/blackhole-config'
import {
  escapingDirection,
  traceAccretion,
} from '@/components/cockpit/scene/blackhole/blackhole-shader'
import { createGasWakes } from '@/components/cockpit/scene/blackhole/flow'
import { createOrbitTable } from '@/components/cockpit/scene/blackhole/orbits'

function turbulence() {
  const size = 64
  const slice = size * size
  const pixels = new Uint8Array(size * slice)
  const noise = new ImprovedNoise()
  const w1 = 0.5 ** 0.65
  const w2 = 0.25 ** 0.65
  let i = 0
  for (let z = 0; z < size; z++) {
    const z8 = z * 0.125
    const z4 = z * 0.25
    const z2 = z * 0.5
    for (let y = 0; y < size; y++) {
      const y8 = y * 0.125
      const y4 = y * 0.25
      const y2 = y * 0.5
      for (let x = 0; x < size; x++) {
        const sum =
          noise.noise(x * 0.125, y8, z8) +
          noise.noise(x * 0.25, y4, z4) * w1 +
          noise.noise(x * 0.5, y2, z2) * w2
        pixels[i++] = THREE.MathUtils.clamp(128 + sum * 110, 0, 255)
      }
    }
  }
  // Store the central differences next to density. Trilinear filtering
  // then gives a smooth 3D gradient at every ray step in one texture read.
  const voxels = new Uint8Array(pixels.length * 4)
  const last = size - 1
  i = 0
  for (let z = 0; z < size; z++) {
    const zPrev = z === 0 ? 0 : -slice
    const zNext = z === last ? 0 : slice
    for (let y = 0; y < size; y++) {
      const yPrev = y === 0 ? 0 : -size
      const yNext = y === last ? 0 : size
      for (let x = 0; x < size; x++) {
        const base = 4 * i
        voxels[base] = pixels[i]!
        voxels[base + 1] = Math.round(
          127.5 +
            (pixels[x === last ? i : i + 1]! - pixels[x === 0 ? i : i - 1]!) *
              0.5
        )
        voxels[base + 2] = Math.round(
          127.5 + (pixels[i + yNext]! - pixels[i + yPrev]!) * 0.5
        )
        voxels[base + 3] = Math.round(
          127.5 + (pixels[i + zNext]! - pixels[i + zPrev]!) * 0.5
        )
        i++
      }
    }
  }
  const map = new THREE.Data3DTexture(voxels, size, size, size)
  map.format = THREE.RGBAFormat
  map.wrapS = map.wrapT = map.wrapR = THREE.MirroredRepeatWrapping
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function createStarField(size = 1536) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const scale = size / 1536
  let seed = 261
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 3200; i++) {
    const x = random() * size
    const y = random() * size
    const r = (0.54 + random() ** 10 * 1.14) * scale
    ctx.fillStyle = i % 4 === 0 ? '#ffd0a1' : '#cbe0ff'
    ctx.globalAlpha = 0.12 + random() ** 3 * 0.86
    ctx.fillRect(x, y, r, r)
    if (i % 297 !== 0) continue
    const radius = 7 * scale
    const halo = ctx.createRadialGradient(x, y, 0, x, y, radius)
    halo.addColorStop(0, '#ffffff')
    halo.addColorStop(0.13, '#9cc8ff61')
    halo.addColorStop(1, '#5589ee00')
    ctx.fillStyle = halo
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    ctx.fillRect(x - 6 * scale, y - 0.32 * scale, 12 * scale, 0.64 * scale)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

// The sky is part of the same HDR scene as the planets. Triplanar stars keep
// their density when looking up from a planet, without a longitude seam.
function makeSky(
  field: THREE.Texture,
  noise: THREE.Data3DTexture,
  orbits: THREE.DataTexture
) {
  const dir = escapingDirection(orbits)
  const faces = dir.mul(dir).pow(3)
  const weights = faces.div(dot(faces, vec3(1)))
  const light = texture(field, dir.xy.mul(0.72))
    .rgb.mul(weights.z)
    .add(texture(field, dir.yz.mul(0.72)).rgb.mul(weights.x))
    .add(texture(field, dir.zx.mul(0.72)).rgb.mul(weights.y))
  const dust = texture3D(noise, dir.mul(0.82)).r
  const detail = texture3D(noise, dir.mul(2.4).add(dust.mul(0.32))).r
  const band = abs(
    dot(dir, vec3(-0.31, 0.92, 0.18)).add(dust.sub(0.5).mul(0.27))
  )
  const haze = band.mul(-6.5).exp().mul(dust.mul(detail).pow(2))
  const tint = mix(vec3(0.024, 0.054, 0.118), vec3(0.105, 0.05, 0.022), dust)
  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  })
  material.colorNode = vec3(0.0007, 0.0012, 0.0028)
    .add(haze.mul(tint))
    .add(light.mul(1.35))
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 16), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  return mesh
}

export function createBlackHole(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  sampleCount: number,
  sharedStars?: THREE.Texture,
  detailLevel: 0 | 1 | 2 = 2
) {
  const field = sharedStars ?? createStarField()
  const ownsStars = sharedStars === undefined
  const noise = turbulence()
  const orbits = createOrbitTable()
  const sky = makeSky(field, noise, orbits)
  const clock = uniform(0)
  const samples = uniform(sampleCount, 'int')
  const detailTier = uniform(detailLevel, 'int')
  const wakes = createGasWakes()
  const wakeMin = uniform(wakes.boundsMin)
  const wakeMax = uniform(wakes.boundsMax)
  // Resolve all gas in one bounded volume using the current scene depth.
  // Local exhaust and launch effects draw afterward against the same solids.
  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    transparent: true,
    fog: false,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  })
  material.fragmentNode = traceAccretion(
    orbits,
    noise,
    wakes.texture,
    wakeMin,
    wakeMax,
    clock,
    samples,
    detailTier
  )
  const gas = new THREE.Mesh(
    new THREE.SphereGeometry(SHADOW_RADIUS * LENS_OUTER + 1, 48, 32),
    material
  )
  gas.renderOrder = 10
  scene.add(sky, gas)
  return {
    wakes,
    stars: field,
    setQuality(count: number, detail: 0 | 1 | 2) {
      samples.value = count
      detailTier.value = detail
    },
    update(dt: number) {
      clock.value += dt
      sky.position.copy(camera.position)
    },
    dispose() {
      scene.remove(sky, gas)
      gas.geometry.dispose()
      material.dispose()
      wakes.texture.dispose()
      sky.material.dispose()
      sky.geometry.dispose()
      if (ownsStars) field.dispose()
      noise.dispose()
      orbits.dispose()
    },
  }
}
