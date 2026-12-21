import { expect, spyOn, test } from 'bun:test'
import * as THREE from 'three/webgpu'
import {
  BH_DEATH_RADIUS,
  BOARD_RANGE,
  EJECTION_DURATION,
  SHIP_CLEARANCE,
  STUN_DURATION,
  VMAX_FLY,
} from '@/components/cockpit/scene/player/player-constants'
import {
  beginTransition,
  canBoard,
  canLand,
  createPlayerState,
  hitAsteroid,
  hitShip,
  respawnPlayer,
  stepFlight,
  stepStunned,
  stepTransition,
  toggleVehicle,
  tryLand,
  tryTakeoff,
  updateParkedShip,
} from '@/components/cockpit/scene/player/player-physics'
import type { PlanetEntry } from '@/components/cockpit/scene/three/planets'
import { SECTIONS } from '@/lib/data/cockpit-sections'

function planetFixture(): PlanetEntry {
  const data = SECTIONS[0]
  if (!data) throw new Error('A planet is required for the landing test')
  return {
    data,
    group: new THREE.Group(),
    mesh: new THREE.Mesh(
      new THREE.SphereGeometry(data.radius),
      new THREE.MeshStandardMaterial()
    ),
    sprite: new THREE.Sprite(),
    spriteMaterial: new THREE.SpriteMaterial(),
    landMesh: null,
    orbit: { radius: 0, phase: 0, angularSpeed: 0, y: 0 },
    prevPosition: new THREE.Vector3(),
    prevRotationY: 0,
  }
}

test('landing and takeoff preserve progress across a long menu pause', () => {
  const planet = planetFixture()
  const clock = spyOn(performance, 'now').mockReturnValue(1_000)
  try {
    for (const target of ['landed', 'flying'] as const) {
      const state = createPlayerState(
        new THREE.Vector3(0, planet.data.radius + 5, 0)
      )
      beginTransition(state, target, planet)
      expect(stepTransition(state, 0.25)).toBe(false)
      const pausedPosition = state.position.clone()
      clock.mockReturnValue(61_000)
      expect(stepTransition(state, 0)).toBe(false)
      expect(state.position.equals(pausedPosition)).toBe(true)
      expect(stepTransition(state, 0.25)).toBe(false)
      expect(stepTransition(state, 0.25)).toBe(true)
      expect(state.phase).toBe(target)
    }
  } finally {
    clock.mockRestore()
    planet.mesh.geometry.dispose()
    planet.mesh.material.dispose()
    planet.sprite.material.dispose()
    planet.spriteMaterial.dispose()
  }
})

const coast = {
  forward: false,
  back: false,
  turnLeft: false,
  turnRight: false,
  run: false,
}

test('the ship uses the same plane and turns as the suit with more thrust', () => {
  const suit = createPlayerState()
  const ship = createPlayerState()
  toggleVehicle(ship)
  for (const pilot of [suit, ship]) {
    for (let i = 0; i < 180; i++)
      stepFlight(
        pilot,
        { ...coast, forward: true, turnLeft: i < 12 },
        1 / 60,
        []
      )
    expect(pilot.position.y).toBe(0)
    expect(pilot.velocity.y).toBe(0)
  }
  expect(ship.forward.distanceTo(suit.forward)).toBeLessThan(0.00001)
  expect(ship.velocity.length()).toBeGreaterThan(VMAX_FLY)
  toggleVehicle(ship)
  expect(ship.velocity.length()).toBeLessThanOrEqual(VMAX_FLY + 1e-6)
})

test('a rock hitting the suit causes a short planar drift with no reset or second hit', () => {
  for (const hz of [30, 60, 144]) {
    const state = createPlayerState(new THREE.Vector3(18, 0, -34))
    state.velocity.set(0, 0, 20)
    const rock = new THREE.Vector3(18, 0.5, -32)
    const start = state.position.clone()
    const heading = state.forward.clone()
    const v = new THREE.Vector3(0, 0, -4)
    expect(hitAsteroid(state, rock, v)).toBe(true)
    expect(state.aboard).toBe(false)
    expect(state.velocity.z).toBeLessThan(0)
    expect(state.phase).toBe('stunned')
    toggleVehicle(state)
    expect(state.aboard).toBe(false)
    for (let i = 0; i < Math.ceil(STUN_DURATION * hz); i++) {
      expect(state.phase).toBe('stunned')
      stepStunned(state, 1 / hz, [])
    }
    expect(state.phase).toBe('flying')
    expect(state.forward.equals(heading)).toBe(true)
    expect(state.position.y).toBe(0)
    expect(state.position.distanceTo(start)).toBeGreaterThan(3)
    expect(state.position.distanceTo(start)).toBeLessThan(30)
    expect(hitAsteroid(state, rock, v)).toBe(false)
    for (let i = 0; i < 2 * hz; i++)
      stepFlight(state, { ...coast, turnRight: true }, 1 / hz, [])
    expect(state.forward.equals(heading)).toBe(false)
    expect(hitAsteroid(state, rock, v)).toBe(true)
  }
})

test('a knockout does not throw the player into the horizon or an automatic landing', () => {
  const state = createPlayerState(new THREE.Vector3(0, 0, -6.2))
  const zero = new THREE.Vector3()
  hitAsteroid(state, new THREE.Vector3(0, 0, -8), zero)
  for (let i = 0; i < 33; i++) {
    stepStunned(state, 0.05, [])
    expect(state.position.length()).toBeGreaterThan(BH_DEATH_RADIUS)
  }
  const p = planetFixture()
  p.group.position.set(0, 0, -48)
  const near = createPlayerState(new THREE.Vector3(0, 0, -60))
  hitAsteroid(near, new THREE.Vector3(0, 0, -61), zero)
  stepStunned(near, 0.05, [p])
  expect(near.phase).toBe('stunned')
  expect(near.position.distanceTo(p.group.position)).toBeGreaterThan(
    p.data.radius + 1.5
  )
})

test('polar takeoff clears the surface and resumes planar control', () => {
  const p = planetFixture()
  p.group.position.set(-54, 0, -36)
  const state = createPlayerState(
    p.group.position.clone().add(new THREE.Vector3(0, -p.data.radius - 1.2, 0))
  )
  state.phase = 'landed'
  state.nearestPlanet = p
  state.up.set(0, -1, 0)
  expect(tryTakeoff(state)).toBe(true)
  for (let frame = 0; frame < 24; frame++) {
    stepTransition(state, 1 / 32)
    expect(state.position.distanceTo(p.group.position)).toBeGreaterThan(
      p.data.radius
    )
    expect(state.up.length()).toBeCloseTo(1)
  }
  expect(state).toMatchObject({ phase: 'flying' })
  expect(state.position.y).toBe(0)
  expect(state.forward.y).toBe(0)
})

test('capture brings back the occupied ship and leaves an independently parked hull alone', () => {
  const pilot = createPlayerState()
  pilot.shipPosition.set(52, 0, 31)
  pilot.position.set(1, 0, 0)
  pilot.phase = 'dead'
  respawnPlayer(pilot)
  expect(pilot.shipPosition.toArray()).toEqual([52, 0, 31])
  expect(pilot).toMatchObject({ phase: 'flying' })
  pilot.aboard = true
  pilot.phase = 'dead'
  pilot.position.set(0, 0, 1)
  respawnPlayer(pilot, true)
  expect(pilot.aboard).toBe(false)
  expect(canBoard(pilot)).toBe(true)
  expect(pilot.position.equals(createPlayerState().position)).toBe(true)
})

test('the well starts smoothly and pulls both suit and ship more strongly toward the core', () => {
  for (const aboard of [false, true]) {
    const pilot = createPlayerState()
    if (aboard) toggleVehicle(pilot)
    expect(pilot.aboard).toBe(aboard)
    let previous = 0
    for (const radius of [81, 80, 79.99, 60, 40, 20, 10, 6]) {
      pilot.position.set(radius, 0, 0)
      pilot.velocity.set(0, 0, 0)
      stepFlight(pilot, coast, 1 / 60, [])
      if (radius >= 80) expect(pilot.lastGravity).toBe(0)
      else expect(pilot.lastGravity).toBeGreaterThan(previous)
      if (radius === 79.99) expect(pilot.lastGravity).toBeLessThan(0.001)
      if (radius === 10) expect(pilot.lastGravity).toBeGreaterThan(12)
      previous = pilot.lastGravity
      expect(pilot.velocity.x < 0).toBe(radius < 80)
      expect(pilot.velocity.z).toBe(0)
    }
    pilot.position.set(20, 0, 0)
    pilot.velocity.set(0, 0, 0)
    for (let i = 0; i < 120; i++) stepFlight(pilot, coast, 1 / 60, [])
    expect(pilot.position.x).toBeLessThan(19)
    expect(pilot.lastGravity).toBeGreaterThan(3)
  }
})

test('a suit facing out can still escape from just outside the capture radius', () => {
  for (const fps of [30, 60, 120]) {
    const pilot = createPlayerState(new THREE.Vector3(0, 0, 6))
    pilot.forward.set(0, 0, 1)
    for (let i = 0; i < fps * 1.5; i++)
      stepFlight(pilot, { ...coast, forward: true }, 1 / fps, [])
    expect(pilot.position.z).toBeGreaterThan(10)
  }
})

test('Gargantua pulls even with idle thrusters and allows powered escape', () => {
  const state = createPlayerState(new THREE.Vector3(0, 0, -80))
  stepFlight(state, coast, 1 / 60, [])
  expect(state.lastGravity).toBe(0)
  state.position.z = -20
  stepFlight(state, coast, 1 / 60, [])
  expect(state.velocity.z).toBeGreaterThan(0)
  expect(state.lastGravity).toBeCloseTo(3)
  state.forward.set(1, 0, 0)
  stepFlight(state, { ...coast, forward: true }, 1 / 60, [])
  expect(state.velocity.z).toBeGreaterThan(0)
  state.forward.set(0, 0, 1)
  state.velocity.z = 20
  for (let i = 0; i < 30; i++)
    stepFlight(state, { ...coast, back: true }, 1 / 60, [])
  expect(state.velocity.z).toBeLessThan(0)
})

test('leaving the hatch parks the ship, and boarding requires returning to it', () => {
  const pilot = createPlayerState()
  expect(canBoard(pilot)).toBe(true)
  toggleVehicle(pilot)
  for (let i = 0; i < 60; i++)
    stepFlight(pilot, { ...coast, forward: true, turnLeft: true }, 1 / 60, [])
  const parked = pilot.position.clone()
  const yaw = pilot.forward.clone()
  toggleVehicle(pilot)
  expect(pilot.position.distanceTo(parked)).toBeGreaterThan(3)
  for (let i = 0; i < 90; i++) {
    stepFlight(pilot, { ...coast, forward: true, turnRight: true }, 1 / 60, [])
    updateParkedShip(pilot, [])
  }
  expect(pilot.shipPosition.equals(parked)).toBe(true)
  expect(pilot.shipForward.equals(yaw)).toBe(true)
  expect(canBoard(pilot)).toBe(false)
  toggleVehicle(pilot)
  expect(pilot.aboard).toBe(false)
  pilot.position.copy(parked)
  pilot.position.z += BOARD_RANGE - 0.01
  toggleVehicle(pilot)
  expect(pilot.aboard).toBe(true)
  expect(pilot.position.equals(parked)).toBe(true)
})

test('the pilot goes through the windshield, regains control and can return for the ship', () => {
  for (const hz of [30, 60, 144]) {
    const pilot = createPlayerState()
    toggleVehicle(pilot)
    const seat = pilot.position.clone()
    pilot.velocity.copy(pilot.forward).multiplyScalar(36)
    const rock = seat.clone().addScaledVector(pilot.forward, 3)
    const drift = new THREE.Vector3(0, 0, -4)
    expect(hitAsteroid(pilot, rock, drift)).toBe(true)
    expect(pilot).toMatchObject({
      aboard: false,
      ejected: true,
      shattered: true,
      phase: 'stunned',
    })
    expect(pilot.velocity.dot(pilot.forward)).toBeGreaterThan(20)
    expect(pilot.position.clone().sub(seat).dot(pilot.forward)).toBeGreaterThan(
      0
    )
    expect(pilot.impact.y).toBeGreaterThan(0)
    expect(canBoard(pilot)).toBe(false)
    for (let frame = 0; frame < Math.ceil(EJECTION_DURATION * hz); frame++) {
      expect(pilot.phase).toBe('stunned')
      stepStunned(pilot, 1 / hz, [])
      updateParkedShip(pilot, [])
    }
    expect(pilot).toMatchObject({
      phase: 'flying',
      ejected: false,
      shattered: true,
    })
    expect(pilot.position.y).toBe(0)
    expect(pilot.shipPosition.equals(seat)).toBe(true)
    expect(pilot.position.distanceTo(seat)).toBeGreaterThan(BOARD_RANGE)
    expect(hitAsteroid(pilot, rock, drift)).toBe(false)
    pilot.position.copy(seat)
    toggleVehicle(pilot)
    expect(pilot).toMatchObject({ aboard: true, shattered: false })
  }
})

test('a fast approach ejects the pilot but a soft landing parks in the moving planet frame', () => {
  const p = planetFixture()
  p.group.position.set(0, 0, -87)
  p.prevPosition.copy(p.group.position)
  const approach = (speed: number) => {
    const pilot = createPlayerState()
    toggleVehicle(pilot)
    pilot.position.copy(p.group.position)
    pilot.position.z -= p.data.radius + 5.32
    pilot.velocity.z = speed
    stepFlight(pilot, coast, 1 / 60, [p])
    return pilot
  }
  const crash = approach(33)
  expect(crash).toMatchObject({
    phase: 'stunned',
    ejected: true,
    shattered: true,
  })
  for (let i = 0; i < 44; i++) {
    stepStunned(crash, 0.05, [p])
    expect(crash.position.distanceTo(p.group.position)).toBeGreaterThan(
      p.data.radius
    )
  }
  expect(crash.phase).toBe('flying')
  const land = approach(5)
  expect(land).toMatchObject({
    phase: 'transitioning',
    aboard: false,
    shattered: false,
  })
  expect(land.anchoredTo).toBe(p)
  const offset = land.shipPosition.clone().sub(p.group.position)
  p.group.position.x += 1.2
  updateParkedShip(land, [p])
  expect(
    land.shipPosition.clone().sub(p.group.position).distanceTo(offset)
  ).toBeLessThan(1e-6)
})

test('a ship knocked out of parking range stops following its planet', () => {
  const carrier = planetFixture()
  carrier.prevPosition.set(50, 0, 0)
  carrier.group.position.set(50, 0, 2)
  const pilot = createPlayerState()
  pilot.anchoredTo = carrier
  pilot.shipPosition.set(50 + carrier.data.radius + SHIP_CLEARANCE + 3, 0, 0)
  const parked = pilot.shipPosition.clone()

  updateParkedShip(pilot, [carrier], 1 / 60)
  expect(pilot.anchoredTo).toBeNull()
  expect(pilot.shipPosition.equals(parked)).toBe(true)
})

test('a ship swept up by a planet remains boardable without forcing an immediate landing', () => {
  const carrier = planetFixture()
  const pilot = createPlayerState()
  carrier.group.position.copy(pilot.shipPosition)
  carrier.group.position.z += carrier.data.radius + 2
  updateParkedShip(pilot, [carrier])
  expect(pilot.shipPosition.distanceTo(carrier.group.position)).toBeCloseTo(
    carrier.data.radius + SHIP_CLEARANCE
  )
  pilot.position.copy(pilot.shipPosition)
  pilot.position.z -= 2
  toggleVehicle(pilot)
  for (let i = 0; i < 60; i++) {
    carrier.group.position.z -= 6 / 60
    stepFlight(pilot, coast, 1 / 60, [carrier])
    expect(pilot.phase).toBe('flying')
    expect(pilot.aboard).toBe(true)
  }
})

function approachHull(speed: number, offset = 0) {
  const pilot = createPlayerState()
  pilot.shipForward.set(0, 0, 1)
  pilot.position
    .copy(pilot.shipPosition)
    .add(new THREE.Vector3(-2.61, 0, offset))
  pilot.velocity.set(speed, 0, 0)
  return pilot
}

test('gentle contact moves both bodies without a knockout or a second inward impulse', () => {
  const pilot = approachHull(4)
  expect(hitShip(pilot, 1 / 60)).toBe(false)
  expect(pilot.hullImpulse).toBeGreaterThan(0)
  expect(pilot.phase).toBe('flying')
  expect(pilot.shipVelocity.x).toBeGreaterThan(0)
  expect(pilot.velocity.x).toBeLessThan(pilot.shipVelocity.x)
  expect(pilot.shipSpin).toBe(0)
  expect(pilot.velocity.x + 4.5 * pilot.shipVelocity.x).toBeCloseTo(4)
  const after = pilot.shipVelocity.clone()
  pilot.position.x += 0.02
  hitShip(pilot, 1 / 60)
  expect(pilot.hullImpulse).toBe(0)
  expect(pilot.shipVelocity.equals(after)).toBe(true)
  toggleVehicle(pilot)
  expect(pilot.aboard).toBe(true)
  expect(pilot.velocity.equals(after)).toBe(true)
})

test('a hard off-center hull strike tumbles the pilot and spins the parked ship the other way', () => {
  const result = [30, 60, 144].map((hz) => {
    const pilot = approachHull(24, 1.3)
    const start = pilot.shipPosition.clone()
    const heading = pilot.shipForward.clone()
    expect(hitShip(pilot, 1 / hz)).toBe(true)
    expect(pilot).toMatchObject({
      phase: 'stunned',
      hitHull: true,
      aboard: false,
      ejected: false,
      shattered: false,
    })
    expect(pilot.velocity.x).toBeLessThan(0)
    expect(pilot.shipSpin).toBeGreaterThan(0)
    expect(pilot.velocity.x + 4.5 * pilot.shipVelocity.x).toBeCloseTo(24)
    expect(hitShip(pilot, 1 / hz)).toBe(false)
    for (let i = 0; i < hz * 2; i++) {
      updateParkedShip(pilot, [], 1 / hz)
      if (pilot.phase === 'stunned') stepStunned(pilot, 1 / hz, [])
    }
    expect(pilot.phase).toBe('flying')
    expect(pilot.hitHull).toBe(false)
    expect(pilot.shipPosition.x).toBeGreaterThan(start.x + 1)
    expect(pilot.shipForward.angleTo(heading)).toBeGreaterThan(0.25)
    expect(pilot.shipPosition.y).toBe(0)
    return pilot
  })
  for (const pilot of result.slice(1)) {
    expect(pilot.shipPosition.distanceTo(result[0]!.shipPosition)).toBeLessThan(
      1e-6
    )
    expect(pilot.shipForward.distanceTo(result[0]!.shipForward)).toBeLessThan(
      1e-6
    )
  }
  const mirrored = approachHull(24, -1.3)
  hitShip(mirrored, 1 / 60)
  expect(mirrored.shipSpin).toBeLessThan(0)
})

test('an approaching ship can knock a stationary suit back, but ejection clears the bow', () => {
  const state = approachHull(0)
  state.shipVelocity.x = -13
  expect(hitShip(state, 1 / 60)).toBe(true)
  expect(state.velocity.x).toBeLessThan(-10)
  const pilot = createPlayerState()
  toggleVehicle(pilot)
  expect(hitShip(pilot, 1 / 60)).toBe(false)
  hitAsteroid(
    pilot,
    pilot.position.clone().add(pilot.forward),
    new THREE.Vector3()
  )
  const momentum = pilot.velocity.clone()
  expect(hitShip(pilot, 1 / 60)).toBe(false)
  expect(pilot.velocity.equals(momentum)).toBe(true)
  expect(pilot.shipVelocity.length()).toBe(0)
})

test('the landing prompt and Space use the same distance and approach speed', () => {
  const state = createPlayerState()
  const planet = planetFixture()
  planet.group.position.copy(state.position)
  planet.group.position.z += planet.data.radius + 13
  state.nearestPlanet = planet
  state.velocity.z = 24
  expect(canLand(state)).toBe(false)
  expect(tryLand(state)).toBe(false)
  state.velocity.z = 3
  expect(canLand(state)).toBe(true)
  expect(tryLand(state)).toBe(true)
  expect(canLand(state)).toBe(false)
})

test('a half deflection produces a half turn and releasing thrust slows the suit', () => {
  const pilot = createPlayerState()
  const keyboard = createPlayerState()
  for (let i = 0; i < 30; i++) {
    stepFlight(pilot, { ...coast, steer: 0.5, forward: true }, 1 / 60, [])
    stepFlight(
      keyboard,
      { ...coast, turnRight: true, forward: true },
      1 / 60,
      []
    )
  }
  const forward = new THREE.Vector3(0, 0, 1)
  expect(pilot.forward.angleTo(forward) * 2).toBeCloseTo(
    keyboard.forward.angleTo(forward)
  )
  const speed = pilot.velocity.length()
  for (let i = 0; i < 30; i++) stepFlight(pilot, coast, 1 / 60, [])
  expect(pilot.velocity.length()).toBeLessThan(speed * 0.4)
})

test('takeoff clears the parked hull and an advancing surface before the next manual burn', () => {
  const carrier = planetFixture()
  carrier.group.position.set(0, 0, -80)
  carrier.prevPosition.copy(carrier.group.position)
  const pilot = createPlayerState()
  toggleVehicle(pilot)
  pilot.nearestPlanet = carrier
  pilot.position.set(0, 0, -80 - carrier.data.radius - 9)
  pilot.forward.set(1, 0, 0)
  expect(tryLand(pilot)).toBe(true)
  for (let i = 0; i < 15; i++) stepTransition(pilot, 0.05)
  expect(pilot.phase).toBe('landed')
  expect(tryTakeoff(pilot)).toBe(true)
  for (let i = 0; i < 15; i++) stepTransition(pilot, 0.05)
  expect(pilot.phase).toBe('flying')
  expect(canBoard(pilot)).toBe(true)
  for (let i = 0; i < 40; i++) {
    carrier.prevPosition.copy(carrier.group.position)
    carrier.group.position.z -= 0.25
    updateParkedShip(pilot, [carrier], 0.05)
    stepFlight(pilot, coast, 0.05, [carrier])
    expect(hitShip(pilot, 0.05)).toBe(false)
    expect(pilot.phase).toBe('flying')
  }
  expect(pilot.velocity.length()).toBe(0)
  stepFlight(pilot, { ...coast, forward: true }, 0.05, [carrier])
  expect(pilot.velocity.dot(pilot.forward)).toBeGreaterThan(0)
})

test('releasing either vehicle brakes to a full stop even while steering, independent of frame rate', () => {
  for (const ship of [false, true]) {
    let distance = 0
    for (const hz of [20, 30, 60, 144]) {
      const pilot = createPlayerState()
      if (ship) toggleVehicle(pilot)
      pilot.velocity.set(0, 0, ship ? 48 : 30)
      const start = pilot.position.clone()
      for (let i = 0; i < hz / 2; i++)
        stepFlight(pilot, { ...coast, turnRight: true }, 1 / hz, [])
      expect(pilot.velocity.length()).toBe(0)
      const travel = start.distanceTo(pilot.position)
      expect(travel).toBeLessThan(ship ? 6.5 : 3.2)
      if (distance) expect(travel).toBeCloseTo(distance, 6)
      distance = travel
      const stopped = pilot.position.clone()
      for (let i = 0; i < hz; i++) stepFlight(pilot, coast, 1 / hz, [])
      expect(pilot.position.equals(stopped)).toBe(true)
    }
  }
})

test('a stationary takeoff and boarding have no automatic forward boost', () => {
  const p = planetFixture()
  p.group.position.set(0, 0, -72)
  const state = createPlayerState()
  state.position
    .copy(p.group.position)
    .add(new THREE.Vector3(0, 0, -p.data.radius - 1.2))
  state.phase = 'landed'
  state.up.set(0, 0, -1)
  state.forward.set(0, 1, 0)
  state.nearestPlanet = p
  tryTakeoff(state)
  for (let i = 0; i < 15; i++) stepTransition(state, 0.05)
  expect(state).toMatchObject({ phase: 'flying' })
  expect(state.forward.z).toBeCloseTo(-1)
  const position = state.position.clone()
  stepFlight(state, coast, 0.05, [p])
  expect(state.position.equals(position)).toBe(true)
  state.anchoredTo = p
  state.shipPosition.copy(position).addScaledVector(state.forward, 5)
  toggleVehicle(state)
  expect(state.aboard).toBe(true)
  expect(state.velocity.length()).toBe(0)
})
