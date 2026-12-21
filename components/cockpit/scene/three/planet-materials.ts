import {
  abs,
  color,
  cross,
  dot,
  Fn,
  float,
  fwidth,
  If,
  length,
  max,
  mix,
  modelPosition,
  normalize,
  normalView,
  normalWorld,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  positionWorld,
  rangeFogFactor,
  sin,
  smoothstep,
  texture3D,
  vec3,
} from 'three/tsl'
import * as THREE from 'three/webgpu'
import { relief } from '@/components/cockpit/scene/three/relief'
import type { PlanetSection } from '@/lib/data/cockpit-sections'

export const SCENE_FOG_NEAR = 240
export const SCENE_FOG_FAR = 660

const air = {
  about: 0xe7d1b3,
  experience: 0x78b5ff,
  projects: 0xff713b,
  skills: 0x43f9ce,
  contact: 0x53a5ff,
  comm: 0xffffff,
}

type Scalar = THREE.Node<'float'>
type Point = THREE.Node<'vec3'>

// Object-space sampling is continuous at the UV seam and both poles. Stop
// adding detail when its wavelength would be smaller than a screen pixel.
function fields(
  volume: THREE.Data3DTexture,
  p: Point = normalize(positionLocal)
) {
  const footprint = length(fwidth(p))
  const sample = (q: Point, rate: number) =>
    texture3D(volume, q.mul(rate / volume.image.width)).level(float(0))
  function noise(q: Point, rate: number) {
    return Fn(() => {
      const visible = smoothstep(0.52, 1.7, footprint.mul(rate)).oneMinus()
      const out = float(0.5).toVar()
      If(visible.greaterThan(0.001), () => {
        out.assign(mix(float(0.5), sample(q, rate).r, visible))
      })
      return out
    })()
  }
  function fbm(q: Point, rate: number) {
    return noise(q, rate)
      .mul(0.51)
      .add(noise(q.yzx.add(0.73), rate * 2.08).mul(0.26))
      .add(noise(q.zxy.sub(0.32), rate * 4.23).mul(0.15))
      .add(noise(q, rate * 8.46).mul(0.08))
  }
  const broad = fbm(p, 3.8)
  const warp = vec3(broad, noise(p.zxy, 4.7), noise(p.yzx, 5.1)).sub(0.5)
  const warped = p.add(warp.mul(0.11))
  const detail = fbm(warped, 16)
  const grain = noise(p, 120).mul(0.57).add(noise(p, 310).mul(0.43))
  return { p, noise, fbm, sample, broad, warped, detail, grain, footprint }
}

export function createRockMaterial(volume: THREE.Data3DTexture) {
  // Use geometry coordinates before instancing so mineral detail turns
  // with the rock and stays fixed throughout its orbit.
  const { p, noise, sample } = fields(volume, positionGeometry)
  const mineral = noise(p, 4.8)
  const flecks = noise(p, 28)
  const chips = sample(p, 32)
  const seam = chips.b.mul(-12).exp()
  const tone = mineral.mul(0.52).add(chips.a.mul(0.29)).add(flecks.mul(0.19))
  const rock = new THREE.MeshStandardNodeMaterial({ flatShading: true })
  const ore = smoothstep(0.6, 0.88, mineral.mul(0.7).add(flecks.mul(0.3)))
  rock.roughnessNode = mix(float(0.86), float(0.29), ore)
  rock.metalnessNode = ore.mul(0.64).add(0.045)
  rock.aoNode = seam.mul(0.52).oneMinus()
  rock.colorNode = mix(
    color(0x282639),
    color(0xb7a694),
    smoothstep(0.2, 0.87, tone)
  ).mul(seam.mul(-0.49).add(1))
  rock.normalNode = relief(
    flecks
      .mul(0.051)
      .add(mineral.mul(0.084))
      .sub(seam.mul(0.06))
      .add(noise(p, 94).mul(0.011))
  )
  const warm = dot(normalWorld, normalize(positionWorld.negate())).saturate()
  rock.emissiveNode = vec3(0.26, 0.076, 0.023).mul(warm.pow(3)).mul(flecks)
  return rock
}

export function createSurfaceMaterial(
  section: PlanetSection,
  volume: THREE.Data3DTexture,
  clock: THREE.UniformNode<'float'>
) {
  const material = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.87 })
  const { p, noise, fbm, sample, broad, warped, detail, grain, footprint } =
    fields(volume)
  const sunlight = dot(normalWorld, normalize(positionWorld.negate()))
  const day = smoothstep(-0.2, 0.42, sunlight)
  const limb = dot(normalView, positionViewDirection)
    .saturate()
    .oneMinus()
    .pow(3.4)
  const haze = color(air[section.id]).mul(limb).mul(day.mul(0.55).add(0.11))
  let albedo: Point
  let glow: Point = vec3(0)
  let height: Scalar = grain.mul(0.026)

  // Coarse relief alters the actual silhouette. Keep its excursion below
  // the suit's foot clearance. Finer relief comes from the same 3D lattice.
  if (!(section.ring || section.isEarth)) {
    const radial = normalize(positionGeometry)
    const coarse = texture3D(
      volume,
      radial.mul(3.8 / volume.image.width)
    ).level(float(0)).r
    const ridges = texture3D(volume, radial.mul(13 / volume.image.width)).level(
      float(0)
    ).r
    const bump = coarse.sub(0.5).mul(0.15).add(ridges.sub(0.5).mul(0.082))
    material.positionNode = positionGeometry.add(radial.mul(bump))
  }

  if (section.id === 'about') {
    // Overlapping calderas with raised rims, dark floors and ejecta.
    const basin = sample(p.add(warped.sub(p).mul(0.36)), 26)
    const pit = sample(warped, 79)
    const bowl = basin.g
      .div(basin.a.mul(0.26).add(0.145))
      .add(detail.sub(0.5).mul(0.145))
    const rim = abs(bowl.sub(1)).mul(-6.2).exp()
    const floor = smoothstep(0.55, 0.98, bowl).oneMinus()
    const small = smoothstep(0.085, 0.245, pit.g)
      .oneMinus()
      .mul(smoothstep(0.01, 0.06, footprint).oneMinus())
    const mineral = broad.mul(0.92).add(detail.mul(0.68)).sub(0.26)
    albedo = mix(
      color(0x302b39),
      color(0xffe6c6),
      mineral
        .sub(floor.mul(0.31))
        .sub(small.mul(0.25))
        .add(rim.mul(0.35))
        .saturate()
    )
    height = height
      .add(rim.mul(0.19))
      .sub(floor.mul(0.41))
      .sub(small.mul(0.115))
      .add(detail.mul(0.185))
      .add(grain.mul(0.019))
    material.aoNode = floor.mul(0.45).add(small.mul(0.23)).oneMinus()
    material.roughnessNode = grain.mul(0.18).add(0.69).sub(rim.mul(0.27))
    material.metalnessNode = smoothstep(0.55, 0.87, mineral).mul(0.12)
  } else if (section.ring) {
    // Differential rotation, blue storm cells and fine ammonia streaks.
    const band = p.y.add(broad.sub(0.5).mul(0.13)).add(detail.mul(0.027))
    const wind = clock.mul(0.015).mul(sin(band.mul(16)).mul(0.4).add(0.88))
    const storm = fbm(vec3(p.x.add(wind), band.mul(7), p.z.sub(wind)), 4.8)
    const stripe = sin(band.mul(47).add(storm.mul(5))).mul(0.16)
    const silk = sin(band.mul(150).add(storm.mul(12)))
      .mul(0.065)
      .mul(smoothstep(0.01, 0.05, footprint).oneMinus())
    const gas = smoothstep(0.21, 0.89, storm.add(stripe).add(silk))
    const blue = mix(color(0x081536), color(0x408ad8), gas)
    albedo = mix(blue, color(0xe6f3ff), gas.pow(2.2)).mul(broad.add(0.63))
    height = storm.mul(0.042).add(silk.mul(0.091))
    material.roughnessNode = storm.mul(0.37).add(0.39)
  } else if (section.id === 'projects') {
    const plates = sample(warped.add(detail.sub(0.5).mul(0.048)), 27)
    const fault = plates.b.add(grain.sub(0.5).mul(0.052))
    const flow = fbm(warped.add(vec3(0, clock.mul(0.022), 0)), 8)
    const lava = smoothstep(0.038, 0.132, fault)
      .oneMinus()
      .mul(smoothstep(0.26, 0.6, broad))
    const vein = abs(detail.sub(0.49))
      .mul(-78)
      .exp()
      .mul(smoothstep(0.48, 0.64, flow))
    const strata = sin(broad.mul(37).add(plates.a.mul(8))).mul(0.13)
    albedo = mix(
      color(0x170f18),
      color(0xd34721),
      detail.add(strata).add(plates.a.mul(0.19)).saturate()
    )
    glow = vec3(3.65, 0.32, 0.016)
      .mul(lava.add(vein.mul(0.63)))
      .mul(flow.add(0.45))
      .add(vec3(2.6, 0.93, 0.075).mul(lava.pow(3)))
    height = height
      .add(fault.mul(0.31))
      .add(detail.mul(0.26))
      .sub(lava.mul(0.17))
      .sub(vein.mul(0.036))
    const glass = smoothstep(0.35, 0.88, flow).mul(lava.oneMinus())
    material.roughnessNode = mix(grain.mul(0.21).add(0.62), float(0.19), glass)
    material.metalnessNode = glass.mul(0.23)
    material.aoNode = fault.mul(4).saturate().mul(0.41).add(0.59)
  } else if (section.id === 'skills') {
    // Fractured sea ice and luminous seams under the auroral curtains.
    const ice = sample(warped, 36)
    const seam = ice.b.mul(-16).exp()
    const frost = smoothstep(
      0.31,
      0.83,
      detail.mul(0.51).add(ice.a.mul(0.38)).add(abs(p.y).mul(0.36))
    )
    albedo = mix(color(0x032138), color(0x55d8cd), frost)
    albedo = mix(
      albedo,
      color(0xcaefff),
      smoothstep(0.61, 0.89, broad.add(ice.a.mul(0.2)))
    )
    glow = vec3(0.021, 1.42, 1.1).mul(seam).mul(broad.add(0.35))
    height = height
      .add(ice.a.mul(0.135))
      .sub(seam.mul(0.13))
      .add(broad.mul(0.084))
    material.ior = 1.31
    material.roughnessNode = frost.mul(0.46).add(0.14)
    material.clearcoatNode = frost.mul(0.7).oneMinus()
    material.clearcoatRoughnessNode = grain.mul(0.21).add(0.08)
  } else {
    // One elevation field drives shelves, beaches, forests and snow lines.
    const coast = broad.mul(0.73).add(detail.mul(0.24)).add(grain.mul(0.03))
    const land = smoothstep(0.506, 0.523, coast)
    const shallows = smoothstep(0.425, 0.512, coast).pow(3)
    const ocean = mix(color(0x032062), color(0x14b7c9), shallows)
    const islands = mix(
      color(0xe6c47b),
      color(0x23744e),
      smoothstep(0.517, 0.56, coast)
    )
    const peak = max(abs(p.y).mul(0.81), coast.add(detail.sub(0.5).mul(0.1)))
    albedo = mix(
      mix(ocean, islands, land),
      color(0xf2f9ff),
      smoothstep(0.657, 0.74, peak)
    )
    const cities = smoothstep(0.65, 0.88, noise(p, 97))
      .mul(land)
      .mul(smoothstep(0.54, 0.61, coast).oneMinus())
    glow = vec3(2.35, 1.05, 0.24).mul(cities).mul(day.oneMinus())
    const waves = noise(p.add(vec3(0, clock.mul(0.002), 0)), 104)
    height = mix(waves.mul(0.019), height.add(coast.mul(0.53)), land)
    material.roughnessNode = mix(waves.mul(0.12).add(0.105), float(0.86), land)
    material.clearcoatNode = land.oneMinus().mul(0.67)
    material.clearcoatRoughness = 0.15
    material.ior = 1.333
  }
  material.colorNode = albedo
    .mul(day.mul(0.72).add(0.34))
    .mul(grain.mul(0.32).add(0.85))
  material.normalNode = relief(height)
  if (material.clearcoatNode) material.clearcoatNormalNode = material.normalNode
  material.emissiveNode = glow.add(haze.mul(section.id === 'about' ? 0.45 : 1))
  return material
}

export function createWeather(
  section: PlanetSection,
  volume: THREE.Data3DTexture,
  clock: THREE.UniformNode<'float'>
) {
  const { p, fbm, broad, warped, noise } = fields(volume)
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  })
  const light = dot(normalWorld, normalize(positionWorld.negate()))
  if (section.isEarth) {
    const coord = warped.add(vec3(clock.mul(0.003), broad.mul(0.09), 0))
    const clouds = fbm(coord, 6).add(fbm(coord.yzx, 26).mul(0.31))
    material.colorNode = vec3(0.84, 0.92, 1).mul(
      smoothstep(-0.3, 0.65, light).mul(1.3).add(0.085)
    )
    material.opacityNode = smoothstep(0.63, 0.86, clouds).mul(0.86)
  } else {
    const curtain = noise(
      vec3(p.x, p.y.mul(0.12), p.z).add(clock.mul(0.007)),
      61
    )
    const band = abs(p.y)
      .add(broad.mul(0.23))
      .sub(0.77)
      .add(sin(p.x.mul(11).add(clock.mul(0.43))).mul(0.045))
    material.blending = THREE.AdditiveBlending
    material.colorNode = mix(
      vec3(0.038, 1.73, 0.74),
      vec3(0.74, 0.09, 1.6),
      smoothstep(-0.03, 0.092, band)
    )
    material.opacityNode = abs(band).mul(-18).exp().mul(curtain.add(0.22))
  }
  return material
}

export function createAtmosphereMaterial(section: PlanetSection) {
  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
  // Projected thickness of a shell seen from behind. Fade out at the
  // silhouette instead of drawing a hard, uniformly bright outer line.
  const path = abs(dot(normalView, positionViewDirection))
  const density = smoothstep(0, 0.34, path).pow(2)
  const light = dot(
    normalize(positionWorld.sub(modelPosition)),
    normalize(positionWorld.negate())
  )
  const sunset = smoothstep(-0.35, 0.6, light)
  const fogFade = rangeFogFactor(SCENE_FOG_NEAR, SCENE_FOG_FAR).oneMinus()
  material.colorNode = color(air[section.id])
  material.opacityNode = density.mul(sunset.mul(0.63).add(0.08)).mul(fogFade)
  return material
}

export function createRingMaterial(radius: number) {
  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    // Preserve the actual gaps while the bands occlude the disk.
    alphaTest: 0.04,
    depthWrite: true,
    fog: true,
  })
  const radial = positionLocal.xy.length().div(radius).sub(1.3).div(0.68)
  const fine = smoothstep(0.006, 0.025, fwidth(radial)).oneMinus()
  const bands = float(0.72)
    .add(sin(radial.mul(154)).mul(fine).mul(0.2))
    .add(sin(radial.mul(41)).mul(0.12))
    .add(sin(radial.mul(11)).mul(0.15))
  const edge = smoothstep(0, 0.11, radial).mul(
    smoothstep(0.9, 1, radial).oneMinus()
  )
  const gap = smoothstep(0.6, 0.619, radial)
    .sub(smoothstep(0.67, 0.695, radial))
    .oneMinus()
  // Distance from the planet's center to the ray towards Gargantua.
  const light = normalize(positionWorld.negate())
  const rel = positionWorld.sub(modelPosition)
  const shadow = smoothstep(-1, 1, dot(rel, light))
    .oneMinus()
    .mul(
      smoothstep(
        radius * 0.9,
        radius * 1.07,
        length(cross(light, rel))
      ).oneMinus()
    )
  const tint = mix(
    color(0xb9dbff),
    color(0xa6c0d8),
    smoothstep(0.46, 0.9, radial)
  )
  material.colorNode = tint.mul(bands).mul(shadow.mul(0.9).oneMinus())
  material.opacityNode = edge.mul(gap).mul(bands).mul(0.94)
  return material
}
