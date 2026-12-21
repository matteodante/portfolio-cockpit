import {
  abs,
  cameraProjectionMatrix,
  clamp,
  exp,
  Fn,
  float,
  fwidth,
  If,
  max,
  mix,
  normalView,
  positionLocal,
  positionViewDirection,
  reflect,
  sin,
  smoothstep,
  texture,
  texture3D,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import * as THREE from 'three/webgpu'
import {
  HOME_LAYER,
  isHomePortrait,
} from '@/components/cockpit/scene/player/home-drift'

// Projected emissive curtains. Inspired by GLSL Studies, Volumes 13
// https://github.com/gokayfem/glsl-studies/blob/main/volumes/animated/13_auroral_curtain.glsl
// A shallow stack of folds replaces volume marching in the landing loop.
const DRIFT_SPEED = 0.105
const CURTAIN_POWER = 0.46
const EDGE_WIDTH = 0.012
const OXYGEN = vec3(0.026, 1, 0.54)
const VIOLET = vec3(0.31, 0.095, 0.82)

type Scalar = THREE.Node<'float'>

export function createHomeAurora(
  scene: THREE.Scene,
  volume: THREE.Data3DTexture,
  stars: THREE.Texture
) {
  const clock = uniform(0)
  const aspect = uniform(1)
  const portrait = uniform(0)
  const opacity = uniform(1)
  const shader = Fn(() => {
    const st = uv()
    const y = st.y
    const t = clock.mul(DRIFT_SPEED)
    const x = st.x.sub(0.5).mul(aspect.clamp(0.91, 2.1)).add(0.5)
    const field = (u: Scalar, v: Scalar, z: number) =>
      texture3D(volume, vec3(u, v, z).div(48)).level(float(0)).r
    // Sample mipmapped stars in uniform control flow (WGSL requirement).
    const pinpricks = texture(stars, vec2(st.x.mul(aspect), y).mul(0.94)).rgb

    // Night side of a planet. Compute the limb first so sky pixels skip the
    // surface fetches and planet pixels skip the nine sky/curtain fetches.
    const dx = x.sub(1.19)
    const limb = y.sub(0.212).add(dx.mul(dx).mul(0.235)).sub(portrait.mul(0.13))
    const aa = max(fwidth(limb), 0.0007)
    const height = abs(limb)

    const sky = vec3(0.0014, 0.0026, 0.007).toVar()
    If(limb.greaterThan(aa.negate()), () => {
      const haze = field(x.mul(3.2), y.mul(4.5).add(t.mul(0.38)), 12)
      const dust = field(x.mul(13), y.mul(16).add(haze), 28)
      sky.addAssign(vec3(0.006, 0.014, 0.034).mul(haze.mul(dust.add(0.28))))
      sky.addAssign(pinpricks.mul(0.6))

      // Magnetic field lines converge above the upper-right edge. Sampling the
      // noise along the projected footpoint keeps the filaments coherent.
      const altitude = y.sub(portrait.mul(0.112))
      const u = x
        .add(altitude.sub(0.5).mul(x.sub(1.34)).mul(0.38))
        .add(t.mul(0.041))
      const twist = sin(u.mul(5.5).sub(t))
        .mul(0.024)
        .add(field(u.mul(8), t, 11).sub(0.5).mul(0.028))
      const path = u.add(twist).toVar()
      const fold = sin(path.mul(5.8).add(0.58).add(t.mul(0.63)))
      const wave = sin(path.mul(11.6).sub(t.mul(0.91)))
      const arc = fold
        .mul(0.101)
        .add(wave.mul(0.032))
        .add(0.542)
        .add(field(path.mul(10.3), t, 12).sub(0.5).mul(0.053))
        .add(path.sub(0.56).mul(0.076))
      const flutter = path.add(sin(path.mul(29).add(t)).mul(0.003))
      const bunch = field(flutter.mul(21), t.mul(1.3), 21)
      const strands = field(flutter.mul(93), t.mul(1.6), 7)
        .mul(0.51)
        .add(field(flutter.mul(224), t, 3).mul(0.31))
        .add(field(flutter.mul(481), t, 2).mul(0.18))
      const rays = strands.mul(strands).mul(2.4).add(0.16).mul(bunch.add(0.35))
      const energy = field(path.mul(5).add(t), t, 34)
        .mul(0.72)
        .add(0.25)
        .mul(smoothstep(-0.2, 0.56, st.x).mul(0.76).add(0.24))
      const curtain = (distance: Scalar, width: number) => {
        const h = max(distance, 0)
        const hem = smoothstep(-width, width * 1.6, distance)
        const feather = exp(abs(distance).mul(-15))
        const columns = hem.mul(exp(h.mul(bunch.mul(4).sub(13))))
        const color = mix(OXYGEN, VIOLET, smoothstep(0.005, 0.245, h))
        return color.mul(columns.mul(rays).add(feather.mul(0.15)))
      }
      const distance = altitude.sub(arc)
      const far = altitude
        .sub(0.466)
        .add(sin(u.mul(6.7).sub(t).add(0.7)).mul(0.064))
      const near = distance.add(0.065).add(sin(path.mul(9).sub(t)).mul(0.057))
      const glow = curtain(distance, EDGE_WIDTH)
        .add(curtain(near, 0.024).mul(0.44))
        .add(curtain(far, 0.018).mul(0.32))
      sky.addAssign(glow.mul(energy).mul(CURTAIN_POWER))
      sky.addAssign(
        vec3(0.008, 0.075, 0.115)
          .mul(exp(abs(distance).mul(-4.3)))
          .mul(haze)
      )
    })

    const atmosphere = exp(height.mul(-24))
      .mul(0.19)
      .add(exp(height.mul(-116)).mul(0.64))
    const rim = exp(height.div(aa.mul(1.3)).negate())
    const light = clamp(x.add(0.055), 0, 1)
    const surface = vec3(0.0012, 0.0045, 0.012).toVar()
    If(limb.lessThan(aa), () => {
      const latitude = max(limb.negate(), 0).sqrt().mul(15)
      const land = field(x.mul(13), latitude, 22)
      const cloud = field(x.mul(36), latitude.mul(3).add(land.mul(2)), 10)
      surface.addAssign(
        vec3(0.039, 0.087, 0.15)
          .mul(land.mul(cloud))
          .mul(exp(height.mul(-10)))
      )
    })
    const body = mix(surface, sky, smoothstep(aa.negate(), aa, limb))
    return body.add(
      vec3(0.085, 0.38, 0.82)
        .mul(atmosphere)
        .add(vec3(0.42, 0.82, 1).mul(rim))
        .mul(light)
    )
  })()

  const material = new THREE.MeshBasicNodeMaterial({
    depthWrite: false,
    transparent: true,
    fog: false,
  })
  // Composite behind the pilot but in front of the launch site, including
  // near-side planets, transparent labels and the parked ship. Project
  // a real view-space depth for both WebGPU and WebGL clip conventions.
  const clip = cameraProjectionMatrix.mul(vec4(0, 0, -11.5, 1))
  material.vertexNode = vec4(positionLocal.xy.mul(clip.w), clip.zw)
  material.colorNode = shader
  material.opacityNode = opacity
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 1000
  mesh.layers.set(HOME_LAYER)
  mesh.layers.enable(0)
  scene.add(mesh)
  return {
    // A soft reflection in view space follows the curvature of the helmet.
    // Avoid a second camera or another environment capture in the idle loop.
    visor(source: THREE.MeshPhysicalMaterial) {
      const film = new THREE.MeshPhysicalNodeMaterial({
        name: source.name,
        color: source.color,
        side: source.side,
        roughness: source.roughness,
        metalness: source.metalness,
        clearcoat: source.clearcoat,
        clearcoatRoughness: source.clearcoatRoughness,
        envMap: source.envMap,
        envMapIntensity: source.envMapIntensity,
      })
      const ray = reflect(positionViewDirection.negate(), normalView)
      const azimuth = ray.x.add(clock.mul(DRIFT_SPEED * 0.26))
      const altitude = ray.y.sub(0.22).add(sin(azimuth.mul(5)).mul(0.12))
      const strands = texture3D(volume, vec3(azimuth, clock.mul(0.008), 0.5)).r
      const light = exp(abs(altitude).mul(-8)).mul(strands.mul(0.14).add(0.04))
      const edge = exp(abs(ray.y.add(0.41)).mul(-26))
      film.emissiveNode = OXYGEN.mul(light)
        .add(vec3(0.026, 0.052, 0.11).mul(edge))
        .mul(smoothstep(-0.2, 0.55, ray.z))
        .mul(opacity)
      return film
    },
    update(time: number, width: number, height: number, weight: number) {
      clock.value = time
      aspect.value = width / Math.max(1, height)
      portrait.value = Number(isHomePortrait(width, height))
      opacity.value = weight
      mesh.visible = weight > 0
    },
    dispose() {
      scene.remove(mesh)
      material.dispose()
      mesh.geometry.dispose()
    },
  }
}
