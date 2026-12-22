import * as THREE from 'three'
import type { PoseName } from '@/components/landing/flight/kit'

type Direction = readonly [x: number, y: number, z: number]
/** Upper and lower limb directions, right side then left, arms then legs. */
type Pose = readonly Direction[]

const BONES = [
  'UpperArmR',
  'ForearmR',
  'UpperArmL',
  'ForearmL',
  'ThighR',
  'ShinR',
  'ThighL',
  'ShinL',
] as const

// Model space: the suit faces +Z and its right arm is on -X.
const POSES: Record<PoseName, Pose> = {
  fly: [
    [-0.3, 1, 0.12],
    [0.02, 1, 0.1],
    [0.42, -0.9, -0.1],
    [0.2, -0.95, 0.12],
    [-0.12, -1, 0.12],
    [-0.08, -0.95, -0.35],
    [0.12, -1, -0.12],
    [0.08, -0.9, -0.5],
  ],
  drift: [
    [-0.77, -0.53, 0.12],
    [-0.65, -0.28, 0.63],
    [0.52, -0.78, -0.19],
    [0.42, -0.65, 0.57],
    [-0.23, -0.61, 0.78],
    [-0.13, -0.95, -0.31],
    [0.18, -0.94, 0.18],
    [0.16, -0.82, -0.55],
  ],
  sit: [
    [-0.62, -0.75, -0.2],
    [-0.12, -0.95, 0.15],
    [0.72, 0.5, 0.15],
    [0.3, 0.95, 0.2],
    [-0.24, -0.12, 0.95],
    [-0.05, -1, 0.12],
    [0.24, -0.12, 0.95],
    [0.05, -0.95, 0.32],
  ],
  dive: [
    [-0.35, 0.95, 0.2],
    [0.05, 1, 0.12],
    [0.5, 0.8, 0.25],
    [0.15, 1, 0.1],
    [-0.12, -1, 0.05],
    [-0.08, -0.95, -0.3],
    [0.16, -0.9, 0.35],
    [0.1, -0.85, -0.6],
  ],
  pull: [
    [-0.75, 0.35, 0.55],
    [-0.45, 0.45, 0.78],
    [0.2, -0.35, 0.9],
    [-0.65, 0.35, 0.65],
    [-0.3, -0.75, 0.6],
    [-0.12, -0.8, -0.6],
    [0.22, -0.95, 0.1],
    [0.1, -0.8, -0.6],
  ],
  throw: [
    [-0.75, 0.65, 0.1],
    [-0.25, 0.95, 0.15],
    [0.75, 0.65, 0.1],
    [0.25, 0.95, 0.15],
    [-0.24, -0.12, 0.95],
    [-0.05, -1, 0.2],
    [0.24, -0.12, 0.95],
    [0.05, -1, 0.05],
  ],
  read: [
    [-0.5, -0.8, 0.35],
    [0.25, -0.15, 0.95],
    [0.5, -0.8, 0.35],
    [-0.25, -0.15, 0.95],
    [-0.3, 0.02, 0.95],
    [-0.05, -0.9, 0.35],
    [0.3, 0.02, 0.95],
    [0.05, -0.9, 0.25],
  ],
  lift: [
    [-0.75, 0.55, 0.3],
    [-0.1, 0.98, 0.12],
    [0.75, 0.55, 0.3],
    [0.1, 0.98, 0.12],
    [-0.28, -0.96, 0.12],
    [-0.04, -1, -0.08],
    [0.28, -0.96, 0.12],
    [0.04, -1, -0.08],
  ],
  wave: [
    [-0.85, 0.42, 0.1],
    [-0.3, 0.95, 0.15],
    [0.45, -0.88, 0.1],
    [0.1, -0.95, 0.3],
    [-0.16, -0.98, 0.06],
    [-0.02, -1, -0.04],
    [0.16, -0.98, 0.04],
    [0.02, -1, -0.04],
  ],
}
/** The low half of a repetition. The rest of the body keeps the lift stance. */
const RACKED: Pose = [
  [-0.72, -0.66, 0.2],
  [0.12, 0.82, 0.55],
  [0.72, -0.66, 0.2],
  [-0.12, 0.82, 0.55],
  ...POSES.lift.slice(4),
]

const HIPS = 0.86

function flame() {
  const geometry = new THREE.ConeGeometry(0.055, 0.7, 16, 6, true)
  geometry.translate(0, -0.35, 0).rotateX(Math.PI)
  const position = geometry.getAttribute('position')
  const colors: number[] = []
  const hot = new THREE.Color(0xc6f6ff)
  const cold = new THREE.Color(0x0a5cff)
  const color = new THREE.Color()
  for (let i = 0; i < position.count; i++) {
    const t = THREE.MathUtils.clamp(position.getY(i) / 0.7, 0, 1)
    color.lerpColors(hot, cold, t).multiplyScalar((1 - t) ** 1.6)
    colors.push(color.r, color.g, color.b)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    })
  )
}

/** The cockpit's own pilot, posed by limb directions instead of its clips. */
export function createSuit(model: THREE.Group) {
  const root = new THREE.Group()
  model.position.y = -HIPS
  root.add(model)
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    node.castShadow = true
    node.frustumCulled = false
  })
  const limbs = BONES.map((name) => {
    const bone = model.getObjectByName(name)
    if (!bone) throw new Error(`The suit has no ${name} bone`)
    const bind = bone.quaternion.clone()
    return {
      bone,
      bind,
      axis: new THREE.Vector3(0, 1, 0).applyQuaternion(bind),
    }
  })
  const chest = model.getObjectByName('Chest')
  const head = model.getObjectByName('Head')
  const chestBind = chest?.quaternion.clone()
  const headBind = head?.quaternion.clone()
  const flames = ['JetL', 'JetR'].flatMap((name) => {
    const nozzle = model.getObjectByName(name)
    if (!nozzle) return []
    const mesh = flame()
    mesh.rotation.x = Math.PI
    nozzle.add(mesh)
    return [mesh]
  })

  const direction = new THREE.Vector3()
  const other = new THREE.Vector3()
  const modelRotation = new THREE.Quaternion()
  const parentRotation = new THREE.Quaternion()
  const swing = new THREE.Quaternion()

  function limbDirection(
    out: THREE.Vector3,
    name: PoseName,
    index: number,
    time: number,
    effort: number
  ) {
    const [x, y, z] = POSES[name][index] ?? [0, -1, 0]
    out.set(x, y, z).normalize()
    if (name === 'lift' && index < 4) {
      const [rx, ry, rz] = RACKED[index] ?? [0, -1, 0]
      other.set(rx, ry, rz).normalize()
      out.lerpVectors(other, out, effort).normalize()
    }
    if (name === 'wave' && index === 1) out.x += Math.sin(time * 5.2) * 0.55
    if (name === 'sit' && index === 3) out.x += Math.sin(time * 4.4) * 0.35
    // Nothing is ever perfectly still out here.
    const sway = name === 'lift' || name === 'wave' ? 0.02 : 0.07
    out.x += Math.sin(time * 0.9 + index * 1.3) * sway
    out.z += Math.cos(time * 0.75 + index * 2.1) * sway
    return out.normalize()
  }
  const target = new THREE.Vector3()

  return {
    root,
    pose(
      from: PoseName,
      to: PoseName,
      blend: number,
      time: number,
      thrust: number,
      effort: number
    ) {
      root.updateWorldMatrix(true, false)
      if (chest && chestBind)
        chest.quaternion
          .copy(chestBind)
          .multiply(
            swing.setFromAxisAngle(
              other.set(1, 0, 0),
              Math.sin(time * 1.3) * 0.02
            )
          )
      if (head && headBind)
        head.quaternion
          .copy(headBind)
          .multiply(
            swing.setFromAxisAngle(
              other.set(0, 1, 0),
              Math.sin(time * 0.6) * 0.18
            )
          )
      model.updateWorldMatrix(false, true)
      model.getWorldQuaternion(modelRotation)
      for (const [i, { bone, bind, axis }] of limbs.entries()) {
        limbDirection(direction, from, i, time, effort)
        limbDirection(target, to, i, time, effort)
        direction.lerp(target, blend).normalize().applyQuaternion(modelRotation)
        bone.parent?.getWorldQuaternion(parentRotation)
        direction.applyQuaternion(parentRotation.invert())
        bone.quaternion.setFromUnitVectors(axis, direction).multiply(bind)
        bone.updateWorldMatrix(false, true)
      }
      for (const mesh of flames) {
        mesh.visible = thrust > 0.03
        mesh.scale.set(1, thrust * (1 + 0.14 * Math.sin(time * 47)), 1)
      }
    },
  }
}
export type Suit = ReturnType<typeof createSuit>
