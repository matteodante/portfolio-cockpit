import { expect, test } from 'bun:test'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as THREE from 'three/webgpu'
import { WINDSHIELD_TIME } from '@/components/cockpit/scene/player/player-constants'
import {
  createPlayerState,
  hitAsteroid,
  toggleVehicle,
} from '@/components/cockpit/scene/player/player-physics'
import { Ragdoll } from '@/components/cockpit/scene/player/ragdoll'
import {
  captureBodyPose,
  pilotModel,
  rigBody,
} from '@/components/cockpit/scene/player/suit-rig'
import { createWindshield } from '@/components/cockpit/scene/player/windshield'
import { disposeSceneGraph } from '@/components/cockpit/scene/three/dispose-helpers'

async function readModel(name: string) {
  const data = await Bun.file(`public/models/cockpit/${name}.glb`).arrayBuffer()
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '')
}

test('the Blender rig plants both feet at rest and alternates arms and legs without accumulating rotations', async () => {
  const suit = pilotModel(await readModel('astronaut'))
  const point = (name: string) =>
    suit.model.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
  const restPose = {
    aboard: false,
    thrust: 0,
    ground: 1,
    stride: 0,
    walk: 0,
    steering: 0,
    doll: null,
    blend: 0,
  }
  const pose = (stride: number, walk: number) =>
    suit.pose(0, { ...restPose, stride, walk })
  try {
    suit.pose(0.1, { ...restPose, thrust: 1, ground: 0, steering: 1 })
    pose(0, 0)
    const rest = point('FootL')
    expect(rest.y).toBeCloseTo(point('FootR').y, 3)
    expect(rest.z).toBeCloseTo(point('FootR').z, 3)
    pose(0, 1)
    const left = point('FootL')
    expect(left.z).toBeGreaterThan(point('FootR').z)
    expect(point('HandL').z).toBeLessThan(point('HandR').z)
    for (let i = 0; i < 60; i++) pose(0, 1)
    expect(point('FootL').distanceTo(left)).toBeLessThan(1e-5)
    pose(Math.PI / 2, 1)
    expect(point('FootR').y).toBeGreaterThan(point('FootL').y)
    pose(Math.PI, 1)
    expect(point('FootL').z).toBeLessThan(point('FootR').z)
    pose(0, -1)
    expect(point('FootL').z).toBeLessThan(point('FootR').z)
    pose(0, 0)
    expect(point('FootL').distanceTo(rest)).toBeLessThan(1e-5)
  } finally {
    suit.dispose()
    disposeSceneGraph(suit.model)
  }
})

test('the actual canopy opens on ejection, stays broken and is restored on boarding', async () => {
  const { scene } = await readModel('ship')
  const canopy = createWindshield(scene)
  const panes: THREE.Object3D[] = []
  scene.traverse((node) => {
    if (
      node.name === 'WindshieldBrace' ||
      (node instanceof THREE.Mesh &&
        /Solar screen|Gold film/.test(node.material.name))
    )
      panes.push(node)
  })
  const fragments = scene.children.find(
    (o) => o instanceof THREE.InstancedMesh
  )!
  try {
    expect(panes.length).toBe(3)
    const pilot = createPlayerState()
    toggleVehicle(pilot)
    hitAsteroid(
      pilot,
      pilot.position.clone().add(pilot.forward),
      new THREE.Vector3()
    )
    canopy.update(pilot, false)
    expect(panes.every((p) => p.visible)).toBe(true)
    pilot.stunElapsed = WINDSHIELD_TIME + 0.03
    canopy.update(pilot, false)
    expect(panes.every((p) => !p.visible)).toBe(true)
    expect(fragments.visible).toBe(true)
    canopy.update(pilot, true)
    expect(fragments.visible).toBe(false)
    pilot.phase = 'flying'
    pilot.ejected = false
    canopy.update(pilot, false)
    expect(panes.every((p) => !p.visible)).toBe(true)
    toggleVehicle(pilot)
    canopy.update(pilot, false)
    expect(panes.every((p) => p.visible)).toBe(true)
  } finally {
    canopy.dispose()
    disposeSceneGraph(scene)
  }
})

test('the animated Blender pilot hands off the seated pose to articulated limbs', async () => {
  const { scene, animations } = await readModel('astronaut')
  const rig = rigBody(scene)
  const mixer = new THREE.AnimationMixer(scene)
  mixer.clipAction(animations.find((a) => a.name === 'Pilot')!).play()
  mixer.update(0.1)
  const pose = captureBodyPose(scene)
  const dt = 1 / 120
  const zero = new THREE.Vector3()
  const doll = new Ragdoll(
    zero,
    scene.quaternion,
    new THREE.Vector3(3, 2, 9),
    dt,
    pose
  )
  for (const { i, j, direction } of pose) {
    const vector = doll.points[j]!.clone().sub(doll.points[i]!).normalize()
    expect(vector.dot(direction)).toBeCloseTo(1, 5)
  }
  const forearm = scene.getObjectByName('ForearmR')!
  const start = forearm.quaternion.clone()
  for (let i = 0; i < 60; i++) {
    doll.step(dt)
    doll.orientation(scene.quaternion)
    rig(doll, 0)
  }
  expect(start.angleTo(forearm.quaternion)).toBeGreaterThan(0.05)
  for (const { i, j, direction } of captureBodyPose(scene)) {
    const vector = doll.points[j]!.clone().sub(doll.points[i]!).normalize()
    expect(vector.dot(direction)).toBeCloseTo(1, 4)
  }
  mixer.stopAllAction()
  mixer.uncacheRoot(scene)
  disposeSceneGraph(scene)
})
