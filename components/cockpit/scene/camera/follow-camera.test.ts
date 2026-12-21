import { expect, test } from 'bun:test'
import * as THREE from 'three/webgpu'
import { projectBoardingTip } from '@/components/cockpit/scene/camera/boarding-tip'
import { updateFollowCamera } from '@/components/cockpit/scene/camera/follow-camera'
import { createOrbitCamera } from '@/components/cockpit/scene/camera/orbit-camera'
import {
  createPlayerState,
  resetShip,
} from '@/components/cockpit/scene/player/player-physics'

test('orbit survives release and gravity, then recenters around the pilot on movement', () => {
  const orbit = createOrbitCamera()
  const camera = new THREE.PerspectiveCamera()
  const position = new THREE.Vector3(0, 0, -50)
  const previousPosition = position.clone()
  const up = new THREE.Vector3(0, 1, 0)
  const forward = new THREE.Vector3(0, 0, 1)
  const update = (moving = false, reducedMotion = false, snap = false) =>
    updateFollowCamera({
      camera,
      position,
      previousPosition,
      up,
      forward,
      phase: 'flying',
      dt: 1 / 60,
      orbit,
      moving,
      reducedMotion,
      snap,
    })
  update(false, false, true)
  const chase = camera.position.clone().sub(position)
  orbit.drag(Math.PI / 0.006, 0)
  update()
  const front = camera.position.clone().sub(position)
  expect(front.z).toBeGreaterThan(0)
  position.z += 2
  update()
  previousPosition.copy(position)
  expect(camera.position.clone().sub(position).distanceTo(front)).toBeLessThan(
    1e-6
  )
  for (let frame = 0; frame < 36; frame++) {
    update(frame === 0)
    expect(camera.position.distanceTo(position)).toBeCloseTo(chase.length(), 4)
    if (frame === 0) expect(camera.position.z).toBeGreaterThan(position.z + 5)
  }
  expect(orbit.active).toBe(false)
  expect(camera.position.clone().sub(position).distanceTo(chase)).toBeLessThan(
    1e-6
  )
  orbit.drag(130, -10000)
  update()
  expect(camera.position.y).toBeLessThan(position.y)
  update(true, true)
  expect(camera.position.clone().sub(position).distanceTo(chase)).toBeLessThan(
    1e-6
  )
  expect(forward.toArray()).toEqual([0, 0, 1])
})

test('camera settles at the same rate on 30, 60 and 144 Hz displays', () => {
  const positions = [30, 60, 144].map((hz) => {
    const camera = new THREE.PerspectiveCamera()
    for (let frame = 0; frame < hz; frame++) {
      updateFollowCamera({
        camera,
        position: new THREE.Vector3(10, 0, 20),
        forward: new THREE.Vector3(0, 0, 1),
        up: new THREE.Vector3(0, 1, 0),
        phase: 'flying',
        dt: 1 / hz,
      })
    }
    return camera.position
  })
  expect(positions[0]?.distanceTo(positions[1] as THREE.Vector3)).toBeLessThan(
    0.000001
  )
  expect(positions[0]?.distanceTo(positions[2] as THREE.Vector3)).toBeLessThan(
    0.000001
  )
})

test('reverse thrust and an impact cannot carry the camera through the pilot', () => {
  const camera = new THREE.PerspectiveCamera()
  const position = new THREE.Vector3(0, 0, -114)
  const previousPosition = position.clone()
  const up = new THREE.Vector3(0, 1, 0)
  const forward = new THREE.Vector3(0, 0, 1)
  for (let frame = 0; frame < 150; frame++) {
    previousPosition.copy(position)
    position.z -= 0.6
    updateFollowCamera({
      camera,
      position,
      previousPosition,
      up,
      forward,
      snap: frame === 0,
      phase: frame < 66 ? 'flying' : 'stunned',
      dt: 1 / 30,
    })
    expect(camera.position.z).toBeLessThan(position.z)
    expect(camera.up.equals(up)).toBe(true)
  }
})

test('portrait framing keeps the outer engine in view at launch', () => {
  const pilot = createPlayerState()
  resetShip(pilot, true)
  for (const aspect of [390 / 844, 320 / 568]) {
    const camera = new THREE.PerspectiveCamera(70, aspect, 0.1, 2000)
    updateFollowCamera({
      camera,
      position: pilot.position,
      forward: pilot.forward,
      up: pilot.up,
      phase: pilot.phase,
      dt: 0,
      snap: true,
    })
    camera.updateMatrixWorld()
    const engine = new THREE.Vector3(-1.72, 0.8, -2.73)
      .multiplyScalar(1.15)
      .applyAxisAngle(
        pilot.up,
        Math.atan2(pilot.shipForward.x, pilot.shipForward.z)
      )
      .add(pilot.shipPosition)
      .project(camera)
    expect(engine.x).toBeGreaterThan(0)
    expect(engine.x).toBeLessThan(1)
  }
})

test('boarding follows the roof scanner and hides when the ship leaves view', () => {
  const viewport = new THREE.Vector2(1000, 500)
  const camera = new THREE.PerspectiveCamera(90, 2, 0.1, 2000)
  const ship = new THREE.Group()
  const scanner = new THREE.Object3D()
  ship.add(scanner)
  scanner.position.set(0, 1.7, 0)
  ship.position.set(4, 0, -10)
  const pixel = new THREE.Vector3()
  const visible = () => projectBoardingTip(scanner, camera, viewport, pixel)
  expect(visible()).toBe(true)
  expect([pixel.x, pixel.y]).toEqual([600, 200])
  camera.position.x = 2
  camera.updateMatrixWorld()
  expect(visible()).toBe(true)
  expect(pixel.x).toBe(550)
  ship.position.x = 25
  expect(visible()).toBe(false)
  ship.position.set(2, 0, 10)
  expect(visible()).toBe(false)
})

test('a partially visible hull keeps a tappable boarding prompt after exiting on mobile', () => {
  const viewport = new THREE.Vector2(390, 844)
  const camera = new THREE.PerspectiveCamera(70, viewport.x / viewport.y)
  const scanner = new THREE.Object3D()
  const pixel = new THREE.Vector3()
  for (const side of [-1, 1]) {
    scanner.position.set(side * 4.1, 1, -10)
    expect(projectBoardingTip(scanner, camera, viewport, pixel)).toBe(true)
    expect(pixel.x).toBeGreaterThanOrEqual(50)
    expect(pixel.x).toBeLessThanOrEqual(viewport.x - 50)
    expect(Math.sign(pixel.x - viewport.x / 2)).toBe(side)
  }
})
