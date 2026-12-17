import {
  abs,
  color,
  dot,
  float,
  normalView,
  positionLocal,
  positionViewDirection,
  rangeFogFactor,
  sin,
  smoothstep,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

export const SCENE_FOG_NEAR = 240
export const SCENE_FOG_FAR = 660

export function createAtmosphereMaterial() {
  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })

  const rim = abs(dot(normalView, positionViewDirection))
    .oneMinus()
    .saturate()
    .pow(2.5)
  const fogFade = rangeFogFactor(SCENE_FOG_NEAR, SCENE_FOG_FAR).oneMinus()

  material.colorNode = color(0x71a9ed)
  material.opacityNode = rim.mul(0.48).mul(fogFade)
  return material
}

export function createRingMaterial(radius: number) {
  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    fog: true,
  })

  const radial = positionLocal.xy.length().div(radius).sub(1.4).div(0.5)
  const bands = float(0.66)
    .add(sin(radial.mul(110)).mul(0.18))
    .add(sin(radial.mul(37)).mul(0.1))
  const edge = smoothstep(0, 0.06, radial).mul(
    smoothstep(0.92, 1, radial).oneMinus()
  )
  const gap = float(1).sub(
    smoothstep(0.62, 0.64, radial)
      .sub(smoothstep(0.67, 0.69, radial))
      .mul(0.8)
  )

  material.colorNode = color(0xd4bb95).mul(bands)
  material.opacityNode = edge.mul(gap).mul(0.72)
  return material
}
