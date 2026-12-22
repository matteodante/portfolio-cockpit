import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { uv } from 'three/tsl'
import {
  AdditiveBlending,
  AnimationMixer,
  Bone,
  ConeGeometry,
  DoubleSide,
  type Group,
  Mesh,
  MeshBasicNodeMaterial,
  type Object3D,
  Quaternion,
  Vector3 as V,
} from 'three/webgpu'
import type { HomeDrift } from '@/components/cockpit/scene/player/home-drift'
import type { Ragdoll } from '@/components/cockpit/scene/player/ragdoll'

export function jets(nodes: Object3D[], length: number) {
  const mat = new MeshBasicNodeMaterial({
    color: 0x84edff,
    transparent: true,
    side: DoubleSide,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  mat.opacityNode = uv().y.oneMinus().pow(2).mul(0.82)
  const geo = new ConeGeometry(length * 0.085, length, 14, 1, true)
  geo.translate(0, length * 0.5, 0)
  return nodes.map((node) => {
    const mesh = new Mesh(geo, mat)
    mesh.renderOrder = 20
    node.add(mesh)
    mesh.rotation.x = length > 1 ? -Math.PI / 2 : Math.PI
    return mesh
  })
}

const links = [
  ['UpperArmR', 3, 4],
  ['ForearmR', 4, 5],
  ['UpperArmL', 6, 7],
  ['ForearmL', 7, 8],
  ['ThighR', 9, 10],
  ['ShinR', 10, 11],
  ['ThighL', 12, 13],
  ['ShinL', 13, 14],
  ['Neck', 1, 2],
] as const
// Sample the animated arms, legs and neck before the mixer leaves the pilot
// clip. The ragdoll can then start folded in the seat, with hands forward.
export function captureBodyPose(model: Group) {
  const rotation = new Quaternion()
  return links.map(([name, i, j]) => {
    model.getObjectByName(name)!.getWorldQuaternion(rotation)
    return { i, j, direction: new V(0, 1, 0).applyQuaternion(rotation) }
  })
}

export function rigBody(model: Group) {
  const bones = links.map(([name, i, j]) => {
    const bone = model.getObjectByName(name) as Bone
    const bind = bone.quaternion.clone()
    return {
      bone,
      i,
      j,
      bind,
      aim: new V(0, 1, 0).applyQuaternion(bind),
      last: bind.clone(),
    }
  })
  const rot = new Quaternion()
  const dir = new V()
  const aimRotation = new Quaternion()
  return (doll: Ragdoll | null, blend: number, drift?: HomeDrift) => {
    for (const { bone, i, j, bind, aim, last } of bones) {
      if (doll) {
        bone.parent!.getWorldQuaternion(rot).invert()
        const points = drift?.points ?? doll.points
        dir.subVectors(points[j]!, points[i]!).normalize()
        if (drift) dir.applyQuaternion(drift.frame)
        dir.applyQuaternion(rot)
        aimRotation.setFromUnitVectors(aim, dir).multiply(bind)
        if (drift) bone.quaternion.slerp(aimRotation, drift.weight)
        else {
          bone.quaternion.copy(aimRotation)
          last.copy(bone.quaternion)
        }
      } else if (blend > 0) bone.quaternion.slerp(last, blend)
    }
  }
}

export function pilotModel(gltf: GLTF) {
  const model = gltf.scene
  const mixer = new AnimationMixer(model)
  const clip = (name: string) =>
    mixer.clipAction(gltf.animations.find((a) => a.name === name)!).play()
  const drift = clip('Drift')
  const boost = clip('Boost')
  const pilot = clip('Pilot')
  const rig = rigBody(model)
  const limbs = ['L', 'R'].map((side) => ({
    thigh: model.getObjectByName(`Thigh${side}`)!,
    shin: model.getObjectByName(`Shin${side}`)!,
    foot: model.getObjectByName(`Foot${side}`)!,
    arm: model.getObjectByName(`UpperArm${side}`)!,
    elbow: model.getObjectByName(`Forearm${side}`)!,
  }))
  const chest = model.getObjectByName('Chest')!
  const head = model.getObjectByName('Head')!
  // The mixer can skip unchanged tracks. Restore the last clean pose before
  // adding procedural offsets, including when a clip is paused.
  const tracks: { bone: Bone; base: Quaternion }[] = []
  model.traverse((bone) => {
    if (bone instanceof Bone)
      tracks.push({ bone, base: bone.quaternion.clone() })
  })
  const plumes = jets(
    ['JetL', 'JetR'].map((name) => model.getObjectByName(name)!),
    0.54
  )
  return {
    model,
    pose(
      dt: number,
      {
        aboard,
        thrust,
        ground,
        stride,
        walk,
        steering,
        doll,
        blend,
        home,
      }: {
        aboard: boolean
        thrust: number
        ground: number
        stride: number
        walk: number
        steering: number
        doll: Ragdoll | null
        blend: number
        home?: HomeDrift | undefined
      }
    ) {
      const flight = aboard ? 0 : 1 - ground
      drift.weight = flight * (1 - thrust)
      boost.weight = flight * thrust
      pilot.weight = Number(aboard)
      for (const { bone, base } of tracks) bone.quaternion.copy(base)
      mixer.update(dt)
      for (const { bone, base } of tracks) base.copy(bone.quaternion)
      for (const plume of plumes) {
        plume.visible = thrust > 0.06
        plume.scale.y = thrust
      }
      if (!aboard) head.rotateY(-0.2 * steering)
      if (ground > 0) {
        // A flatter stance phase keeps the planted boot moving back at
        // close to the same speed as the surface.
        const swing =
          (Math.asin(0.94 * Math.cos(stride)) / Math.asin(0.94)) * walk
        const lift = Math.sin(stride)
        const weight = Math.abs(walk)
        chest.rotateX(0.12 * walk)
        chest.rotateY(-0.12 * swing)
        for (const [i, limb] of limbs.entries()) {
          const side = i === 0 ? 1 : -1
          const reach = side * swing
          const knee = Math.max(0, -side * lift) * weight * 0.92
          const hip = -0.55 * reach - 0.45 * knee
          limb.thigh.rotateX(hip)
          limb.shin.rotateX(knee)
          limb.foot.rotateX(-hip - knee * 0.8)
          limb.arm.rotateX(0.52 * reach)
          limb.elbow.rotateX(-0.38 * weight)
        }
      }
      rig(home?.doll ?? doll, blend, home)
      if (home) {
        head.rotateY(home.local.x * 0.36 * home.weight)
        head.rotateX(-home.local.y * 0.24 * home.weight)
      }
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(model)
    },
  }
}
