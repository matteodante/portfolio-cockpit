import {
  abs,
  dot,
  exp,
  float,
  fwidth,
  length,
  max,
  mix,
  normalView,
  positionGeometry,
  positionViewDirection,
  positionWorld,
  reflectVector,
  smoothstep,
  texture3D,
  uniform,
  vec3,
} from 'three/tsl'
import type * as THREE from 'three/webgpu'
import {
  DISK_AXIS,
  DISK_INNER,
  DISK_OUTER,
  HORIZON,
} from '@/components/cockpit/scene/blackhole/blackhole-config'
import { relief } from '@/components/cockpit/scene/three/relief'

// Follow the Blender material slots. Rest coordinates keep the fabric grain
// attached to the suit when its bones rotate during a tumble.
export function finishModel(
  mat: THREE.MeshPhysicalNodeMaterial,
  volume: THREE.Data3DTexture
) {
  if (/Ion|Warm lamp/.test(mat.name)) return
  const fabric = /Linen|Vulcanised seal|Basalt/.test(mat.name)
  const glass = /Amber laminate|Solar screen|Gold film/.test(mat.name)
  const metal = /titanium|Graphite/.test(mat.name)
  const p = positionGeometry
  const footprint = length(fwidth(p))
  const grain = (rate: number, stretch = 1) => {
    const uvw = p.mul(vec3(rate, rate * stretch, rate)).div(volume.image.width)
    const resolved = smoothstep(
      0.38,
      1.65,
      footprint.mul(rate * stretch)
    ).oneMinus()
    return texture3D(volume, uvw).r.sub(0.5).mul(resolved)
  }
  const coarse = grain(fabric ? 12 : 5)
  const fine = grain(fabric ? 75 : 28, metal ? 4 : 1)
  const variation = coarse.mul(0.7).add(fine)
  const hardSurface = metal ? 0.009 : 0.004
  const strength = fabric ? 0.022 : hardSurface
  // Keep the program shared across paint colors with different PBR values.
  const rough = variation
    .mul(glass ? 0.036 : 0.26)
    .add(uniform(mat.roughness))
    .clamp(0.07, 0.96)
  mat.roughnessNode = rough
  if (!glass) {
    mat.normalNode = relief(coarse.mul(strength).add(fine.mul(strength * 0.31)))
    mat.clearcoatNormalNode = mat.normalNode
    mat.clearcoatRoughnessNode = rough.mul(0.55)
  }
  if (fabric) return

  // Approximate the extended light source in the reflection lobe. Project
  // the reflected ray into the disk's own frame and widen it by roughness.
  const axis = vec3(...DISK_AXIS).normalize()
  const t = max(0, dot(positionWorld.negate(), reflectVector))
  const closest = positionWorld.add(reflectVector.mul(t))
  const rise = dot(closest, axis)
  const span = length(closest.sub(axis.mul(rise)))
  const blur = rough
    .mul(rough)
    .mul(t)
    .add(HORIZON * 0.44)
  const band = exp(abs(rise).div(blur).negate())
    .mul(smoothstep(HORIZON * DISK_INNER * 0.54, HORIZON * DISK_INNER, span))
    .mul(
      smoothstep(HORIZON * DISK_INNER, HORIZON * DISK_OUTER, span).oneMinus()
    )
  const edge = dot(normalView, positionViewDirection)
    .saturate()
    .oneMinus()
    .pow(5)
  const fresnel = mix(uniform(0.044 + 0.46 * mat.metalness), float(1), edge)
  const glint = band
    .mul(fresnel)
    .mul(rough.oneMinus().pow(3))
    .mul(smoothstep(0, HORIZON * 2, t))
  const reflected = vec3(2.85, 0.89, 0.23).mul(glint)
  const aurora = mat.emissiveNode as THREE.Node<'vec3'> | null
  mat.emissiveNode = aurora ? aurora.add(reflected) : reflected
}
