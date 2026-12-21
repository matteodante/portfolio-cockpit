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
  const pixels = new Uint8Array(size ** 3)
  const noise = new ImprovedNoise()
  for (let i = 0; i < pixels.length; i++) {
    const x = i % size
    const y = Math.floor(i / size) % size
    const z = Math.floor(i / (size * size))
    let sum = 0
    for (let s = 8; s >= 2; s /= 2) {
      sum += noise.noise(x / s, y / s, z / s) * (s / 8) ** 0.65
    }
    pixels[i] = THREE.MathUtils.clamp(128 + sum * 110, 0, 255)
  }
  // Store the central differences next to density. Trilinear filtering
  // then gives a smooth 3D gradient at every ray step in one texture read.
  const voxels = new Uint8Array(pixels.length * 4)
  const strides = [1, size, size * size]
  for (let i = 0; i < pixels.length; i++) {
    voxels[4 * i] = pixels[i]!
    for (let axis = 0; axis < 3; axis++) {
      const stride = strides[axis]!
      const coord = Math.floor(i / stride) % size
      const next = pixels[coord === size - 1 ? i : i + stride]!
      const prev = pixels[coord === 0 ? i : i - stride]!
      voxels[4 * i + 1 + axis] = Math.round(127.5 + (next - prev) * 0.5)
    }
  }
  const map = new THREE.Data3DTexture(voxels, size, size, size)
  map.format = THREE.RGBAFormat
  map.wrapS = map.wrapT = map.wrapR = THREE.MirroredRepeatWrapping
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

function stars() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1536
  const ctx = canvas.getContext('2d')!
  let seed = 261
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, 1536, 1536)
  for (let i = 0; i < 3200; i++) {
    const x = random() * 1536
    const y = random() * 1536
    const r = 0.54 + random() ** 10 * 1.14
    ctx.fillStyle = i % 4 === 0 ? '#ffd0a1' : '#cbe0ff'
    ctx.globalAlpha = 0.12 + random() ** 3 * 0.86
    ctx.fillRect(x, y, r, r)
    if (i % 297 !== 0) continue
    const halo = ctx.createRadialGradient(x, y, 0, x, y, 7)
    halo.addColorStop(0, '#ffffff')
    halo.addColorStop(0.13, '#9cc8ff61')
    halo.addColorStop(1, '#5589ee00')
    ctx.fillStyle = halo
    ctx.fillRect(x - 7, y - 7, 14, 14)
    ctx.fillRect(x - 6, y - 0.32, 12, 0.64)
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
  sampleCount: number
) {
  const field = stars()
  const noise = turbulence()
  const orbits = createOrbitTable()
  const sky = makeSky(field, noise, orbits)
  const clock = uniform(0)
  const samples = uniform(sampleCount, 'int')
  const wakes = createGasWakes()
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
    clock,
    samples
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
    setSamples(count: number) {
      samples.value = count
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
      field.dispose()
      noise.dispose()
      orbits.dispose()
    },
  }
}
