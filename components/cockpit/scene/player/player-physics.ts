import * as THREE from 'three/webgpu'
import { gasDensity } from '@/components/cockpit/scene/blackhole/flow'
import {
  ACCEL_FLY,
  BH_DEATH_RADIUS,
  BH_GRAV_RADIUS,
  BH_GRAV_STRENGTH,
  BOARD_RANGE,
  COLLISION_EXTRA,
  CRASH_SPEED,
  DRAG_TANG,
  EJECTION_DURATION,
  IMPACT_GRACE,
  LAND_DIST_EXTRA,
  LAND_GAP,
  LAND_VEL_MAX,
  RESPAWN_POS,
  RUN_MULT,
  SHIP_CLEARANCE,
  STRIDE_RATE,
  STUN_DURATION,
  TAKEOFF_CLEARANCE,
  TRANS_DURATION,
  TURN_RATE_FLY,
  TURN_RATE_LANDED,
  VMAX_FLY,
  VMAX_SHIP,
  WALK_SPEED,
} from '@/components/cockpit/scene/player/player-constants'
import type { PlanetEntry } from '@/components/cockpit/scene/three/planets'
import type { PlanetSection } from '@/lib/data/cockpit-sections'
import type { PlayerPhase } from '@/lib/types/player'

export type PlayerState = {
  position: THREE.Vector3
  velocity: THREE.Vector3
  up: THREE.Vector3
  forward: THREE.Vector3
  phase: PlayerPhase
  stride: number
  aboard: boolean
  shipPosition: THREE.Vector3
  shipForward: THREE.Vector3
  shipVelocity: THREE.Vector3
  shipSpin: number
  hullImpulse: number
  hitHull: boolean
  anchoredTo: PlanetEntry | null
  ejected: boolean
  shattered: boolean
  stunElapsed: number
  impactGrace: number
  impact: THREE.Vector3
  nearestPlanet: PlanetEntry | null
  /** Active simulation seconds; menu/visibility pauses do not consume it. */
  transitionElapsed: number
  transitionFromPos: THREE.Vector3
  transitionToPos: THREE.Vector3
  transitionFromUp: THREE.Vector3
  transitionFromForward: THREE.Vector3
  transitionToUp: THREE.Vector3
  transitionTarget: 'flying' | 'landed'
  transitionPlanet: PlanetEntry | null
  /** Target offset relative to the transition planet's current center, so the
   *  lerp destination tracks the planet as it orbits the black hole. */
  transitionToOffset: THREE.Vector3
  /** Magnitude of the BH gravity vector applied during the last `stepFlight`
   *  call (0 when outside `BH_GRAV_RADIUS` or in another phase). Drives the
   *  HUD gravity gauge. */
  lastGravity: number
}

export type PlayerInput = {
  forward: boolean
  back: boolean
  turnLeft: boolean
  turnRight: boolean
  run: boolean
  steer?: number
  throttle?: number
}

export function driveAxis(input: PlayerInput) {
  return (Number(input.forward) - Number(input.back)) * (input.throttle ?? 1)
}

export function turnAxis(input: PlayerInput) {
  return input.turnLeft || input.turnRight
    ? Number(input.turnRight) - Number(input.turnLeft)
    : (input.steer ?? 0)
}

/** Match the follow camera's framing to the suit's landing blend. */
export function groundWeight(state: PlayerState) {
  if (state.phase !== 'transitioning') return Number(state.phase === 'landed')
  const progress = THREE.MathUtils.smoothstep(
    state.transitionElapsed,
    0,
    TRANS_DURATION
  )
  return state.transitionTarget === 'flying' ? 1 - progress : progress
}

export type NearestLocked = {
  nearest: PlanetEntry | null
  locked: PlanetSection | null
}

const WORLD_UP = new THREE.Vector3(0, 1, 0)
const LOCK_SURFACE_DIST = LAND_DIST_EXTRA

const _nearestResult: NearestLocked = { nearest: null, locked: null }
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _accel = new THREE.Vector3()
const _turn = new THREE.Quaternion()
const _fraction = new THREE.Quaternion()

const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2

export function createPlayerState(
  startPos = new THREE.Vector3(...RESPAWN_POS),
  compact = false
): PlayerState {
  const state: PlayerState = {
    position: startPos.clone(),
    velocity: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
    forward: new THREE.Vector3(0, 0, 1),
    phase: 'flying',
    stride: 0,
    aboard: false,
    shipPosition: new THREE.Vector3(),
    shipForward: new THREE.Vector3(),
    shipVelocity: new THREE.Vector3(),
    shipSpin: 0,
    hullImpulse: 0,
    hitHull: false,
    anchoredTo: null,
    ejected: false,
    shattered: false,
    stunElapsed: 0,
    impactGrace: 0,
    impact: new THREE.Vector3(),
    nearestPlanet: null,
    transitionElapsed: 0,
    transitionFromPos: new THREE.Vector3(),
    transitionToPos: new THREE.Vector3(),
    transitionFromUp: new THREE.Vector3(),
    transitionFromForward: new THREE.Vector3(),
    transitionToUp: new THREE.Vector3(),
    transitionTarget: 'flying',
    transitionPlanet: null,
    transitionToOffset: new THREE.Vector3(),
    lastGravity: 0,
  }
  resetShip(state, compact)
  return state
}

// A parked ship survives capture. Return the hull to spawn only if the
// pilot was inside it when they crossed the horizon.
export function respawnPlayer(state: PlayerState, compact = false) {
  state.position.set(...RESPAWN_POS)
  state.velocity.set(0, 0, 0)
  state.up.copy(WORLD_UP)
  state.forward.set(0, 0, 1)
  state.phase = 'flying'
  state.impactGrace = 0
  state.lastGravity = 0
  state.nearestPlanet = null
  if (state.aboard) resetShip(state, compact)
}

/** Keep `forward` strictly tangential to `up` and unit length. */
export function projectForwardOntoUp(state: PlayerState): void {
  const fu = state.forward.dot(state.up)
  if (Math.abs(fu) > 0.0001) {
    state.forward.addScaledVector(state.up, -fu).normalize()
  }
  if (state.forward.lengthSq() < 0.0001) {
    if (Math.abs(state.up.x) < 0.9) state.forward.set(1, 0, 0)
    else state.forward.set(0, 1, 0)
    state.forward
      .addScaledVector(state.up, -state.forward.dot(state.up))
      .normalize()
  }
}

export function lerpUpToWorld(state: PlayerState, lerpFactor: number): void {
  state.up.lerp(WORLD_UP, lerpFactor).normalize()
}

/** Nearest planet (by center) and currently locked section (within surface distance). */
export function updateNearestLocked(
  state: PlayerState,
  planets: readonly PlanetEntry[]
): NearestLocked {
  let nearest: PlanetEntry | null = null
  let nearestDist = Number.POSITIVE_INFINITY
  let locked: PlanetSection | null = null
  let lockedSurfaceDist = Number.POSITIVE_INFINITY
  // biome-ignore lint/style/useForOf: hot path — avoid iterator allocation
  for (let i = 0; i < planets.length; i++) {
    const p = planets[i] as PlanetEntry
    const d = state.position.distanceTo(p.group.position)
    if (d < nearestDist) {
      nearestDist = d
      nearest = p
    }
    const sd = d - p.data.radius
    if (sd < LOCK_SURFACE_DIST && sd < lockedSurfaceDist) {
      lockedSurfaceDist = sd
      locked = p.data
    }
  }
  state.nearestPlanet = nearest
  _nearestResult.nearest = nearest
  _nearestResult.locked = locked
  return _nearestResult
}

export function beginTransition(
  state: PlayerState,
  target: 'flying' | 'landed',
  planet: PlanetEntry
): void {
  if (state.aboard) {
    parkShip(state)
    state.anchoredTo = planet
    _a.subVectors(state.position, planet.group.position).normalize()
    // Park beside the landing site, clear of the outward launch path.
    const orbitRadius = planet.data.radius + 6.6
    const side = _b.crossVectors(WORLD_UP, _a).dot(state.forward) > 0 ? -1 : 1
    _a.applyAxisAngle(WORLD_UP, (side * 7.6) / orbitRadius)
    state.shipPosition
      .copy(planet.group.position)
      .addScaledVector(_a, orbitRadius)
  }
  state.velocity.set(0, 0, 0)
  state.stride = 0
  state.phase = 'transitioning'
  state.lastGravity = 0
  state.transitionElapsed = 0
  state.transitionTarget = target
  state.transitionPlanet = planet
  state.transitionFromPos.copy(state.position)
  state.transitionFromUp.copy(state.up)
  state.transitionFromForward.copy(state.forward)

  _a.copy(state.position).sub(planet.group.position)
  const d = _a.length() || 0.0001
  _a.multiplyScalar(1 / d)

  if (target === 'landed') {
    state.transitionToOffset
      .copy(_a)
      .multiplyScalar(planet.data.radius + LAND_GAP)
    state.transitionToPos
      .copy(planet.group.position)
      .add(state.transitionToOffset)
    state.transitionToUp.copy(_a)
    return
  }

  // Takeoff: land in the planets' flight plane (world-up tangent).
  _b.copy(_a).addScaledVector(WORLD_UP, -_a.dot(WORLD_UP))
  if (_b.lengthSq() < 0.0001) {
    _b.copy(state.forward).addScaledVector(
      WORLD_UP,
      -state.forward.dot(WORLD_UP)
    )
  }
  if (_b.lengthSq() < 0.0001) _b.set(1, 0, 0)
  _b.normalize()
  state.transitionToOffset
    .copy(_b)
    .multiplyScalar(planet.data.radius + LAND_GAP + TAKEOFF_CLEARANCE)
  state.transitionToPos
    .copy(planet.group.position)
    .add(state.transitionToOffset)
  state.transitionToUp.copy(WORLD_UP)
}

export function canLand(state: PlayerState) {
  const nearest = state.nearestPlanet
  if (!nearest || state.phase !== 'flying') return false
  _a.subVectors(state.position, nearest.group.position)
  const d = _a.length()
  return (
    d <= nearest.data.radius + LAND_DIST_EXTRA &&
    Math.abs(state.velocity.dot(_a)) <= LAND_VEL_MAX * d
  )
}

export function tryLand(state: PlayerState): boolean {
  if (!(state.nearestPlanet && canLand(state))) return false
  beginTransition(state, 'landed', state.nearestPlanet)
  return true
}

/** Returns true if a takeoff was initiated. */
export function tryTakeoff(state: PlayerState): boolean {
  const planet = state.nearestPlanet
  if (!planet) return false
  beginTransition(state, 'flying', planet)
  return true
}

function turn(
  state: PlayerState,
  input: PlayerInput,
  dt: number,
  rate: number
): void {
  const dir = turnAxis(input)
  if (dir === 0) return
  const ang = -dir * rate * dt
  const cos = Math.cos(ang)
  const sin = Math.sin(ang)
  _a.copy(state.forward)
  _b.crossVectors(state.up, _a)
  state.forward
    .copy(_a)
    .multiplyScalar(cos)
    .addScaledVector(_b, sin)
    .normalize()
  projectForwardOntoUp(state)
}

function integratePlane(
  state: PlayerState,
  dt: number,
  drag: number,
  hold = false
) {
  const d = state.position.length()
  // Match zero acceleration at the edge of the well. Bound the force at
  // capture distance so a long tick cannot send the pilot across the origin.
  state.lastGravity =
    d < BH_GRAV_RADIUS
      ? BH_GRAV_STRENGTH *
        (1 / Math.max(d, BH_DEATH_RADIUS) ** 2 - 1 / BH_GRAV_RADIUS ** 2)
      : 0
  if (hold && !state.lastGravity) {
    // Integrate dv/dt = -k*v - brake up to the stop.
    const speed = state.velocity.length()
    if (!speed) return
    const k = state.aboard ? 6 : 8
    const brake = state.aboard ? 26 : 20
    const stop = Math.log1p((k * speed) / brake) / k
    const t = Math.min(stop, dt)
    const next =
      t >= stop ? 0 : speed + (speed + brake / k) * Math.expm1(-k * t)
    const travel = (speed - next - brake * t) / k
    state.position.addScaledVector(state.velocity, travel / speed)
    state.velocity.multiplyScalar(next / speed)
    return
  }
  _accel.addScaledVector(state.position, -state.lastGravity / Math.max(d, 1))

  // Integrate continuous linear drag rather than applying a per-frame impulse.
  // A small additional drag when cutting through the disk. The ship
  // has more inertia. Gravity and controls remain on the flight plane.
  const gasDrag = gasDensity(state.position) * (state.aboard ? 0.095 : 0.22)
  const rate = -60 * Math.log(hold ? 0.985 : drag) + gasDrag
  const response = -Math.expm1(-rate * dt) / rate
  _b.copy(state.velocity)
  state.velocity
    .multiplyScalar(1 - rate * response)
    .addScaledVector(_accel, response)
  state.velocity.y = 0
  state.velocity.clampLength(0, state.aboard ? VMAX_SHIP : VMAX_FLY)
  state.position.addScaledVector(_b.add(state.velocity), dt * 0.5)
  state.position.y = 0
}

function deflectFromHorizon(state: PlayerState) {
  const limit = BH_DEATH_RADIUS + 1
  if (state.position.lengthSq() >= limit * limit) return
  _a.copy(state.position).normalize()
  state.position.copy(_a).multiplyScalar(limit)
  const inward = Math.min(0, state.velocity.dot(_a))
  state.velocity.addScaledVector(_a, 9 - inward)
}

export function resetShip(state: PlayerState, compact = false) {
  state.aboard = state.shattered = state.ejected = false
  state.hitHull = false
  state.hullImpulse = 0
  state.shipVelocity.set(0, 0, 0)
  state.shipSpin = 0
  state.anchoredTo = null
  state.shipPosition
    .copy(state.position)
    .add(_a.set(compact ? -3.32 : -6.4, 0, compact ? 11.35 : 8.5))
  state.shipForward.set(compact ? 0.085 : 0.52, 0, 0.85).normalize()
}

function parkShip(state: PlayerState) {
  state.shipPosition.copy(state.position)
  state.shipVelocity.set(0, 0, 0)
  state.shipSpin = 0
  state.shipForward.copy(state.forward)
  state.aboard = false
  state.anchoredTo = null
}

/** The parked hull moves only through contact or its carrier planet. */
export function updateParkedShip(
  state: PlayerState,
  planets: readonly PlanetEntry[],
  dt = 0
) {
  if (state.aboard) return
  const p = state.anchoredTo
  const pos = state.shipPosition
  const velocity = state.shipVelocity
  if (p) {
    // Translation follows the carrier only while the hull remains within
    // the parking orbit. An impact can launch it back into free flight.
    const release = p.data.radius + SHIP_CLEARANCE + 2.5
    if (pos.distanceToSquared(p.prevPosition) > release * release)
      state.anchoredTo = null
    else pos.add(_a.subVectors(p.group.position, p.prevPosition))
  }
  // Integrate the decaying velocities exactly, even for long frames.
  const drag = Math.exp(-1.28 * dt)
  const spinDrag = Math.exp(-1.7 * dt)
  pos.addScaledVector(velocity, (1 - drag) / 1.28)
  velocity.multiplyScalar(drag)
  state.shipForward.applyAxisAngle(
    WORLD_UP,
    (state.shipSpin * (1 - spinDrag)) / 1.7
  )
  state.shipSpin *= spinDrag

  // Keep the hull accessible if it is pushed toward the event horizon.
  const safe = BH_DEATH_RADIUS + 3.8
  if (pos.lengthSq() < safe * safe) {
    _a.copy(pos).normalize()
    pos.copy(_a).multiplyScalar(safe)
    velocity.addScaledVector(_a, -1.28 * Math.min(0, velocity.dot(_a)))
  }

  for (const planet of planets) {
    const limit = planet.data.radius + SHIP_CLEARANCE
    _a.subVectors(pos, planet.group.position)
    if (_a.lengthSq() >= limit * limit) continue
    state.anchoredTo = planet
    if (_a.lengthSq() < 1e-8) _a.copy(state.shipForward)
    _a.normalize()
    pos.copy(planet.group.position).addScaledVector(_a, limit)
    velocity.addScaledVector(_a, -Math.min(0, velocity.dot(_a)))
    break
  }
}

/** Impulse against the closest point of the capsule around the fuselage.
 * Spin contributes to the relative speed at the contact, not at the center. */
export function hitShip(state: PlayerState, dt: number) {
  state.hullImpulse = 0
  if (
    state.aboard ||
    (state.phase !== 'flying' && state.phase !== 'stunned') ||
    (state.ejected && state.stunElapsed < 0.5)
  )
    return false
  const axis = state.shipForward
  const n = _a.subVectors(state.position, state.shipPosition)
  const arm = THREE.MathUtils.clamp(n.dot(axis), -2.05, 1.58)
  n.addScaledVector(axis, -arm)
  const radius = 1.94 + 0.73
  const d = n.length()
  if (d >= radius) return false
  if (d < 1e-6) n.crossVectors(WORLD_UP, axis)
  else n.multiplyScalar(1 / d)

  const invMass = 1 / 4.5
  const invInertia = invMass / 4.2
  const lever = arm * (axis.z * n.x - axis.x * n.z)
  const relative = _b.subVectors(state.velocity, state.shipVelocity)
  const carrier = state.anchoredTo
  if (carrier && dt > 0)
    relative.addScaledVector(
      _c.subVectors(carrier.group.position, carrier.prevPosition),
      -1 / dt
    )
  const closing = state.shipSpin * lever - relative.dot(n)
  const separation = (radius - d + 0.001) / (1 + invMass)
  state.position.addScaledVector(n, separation)
  state.shipPosition.addScaledVector(n, -separation * invMass)
  if (closing <= 0) return false
  const restitution = 0.16 + 0.52 * THREE.MathUtils.smoothstep(closing, 1, 13)
  const impulse =
    ((1 + restitution) * closing) / (1 + invMass + lever * lever * invInertia)
  state.hullImpulse = impulse
  state.velocity.addScaledVector(n, impulse)
  state.shipVelocity.addScaledVector(n, -impulse * invMass)
  state.shipSpin -= impulse * lever * invInertia
  if (closing < 10 || state.phase !== 'flying' || state.impactGrace > 0)
    return false
  state.impact.copy(n).multiplyScalar(impulse)
  state.hitHull = true
  state.phase = 'stunned'
  state.stunElapsed = 0
  return true
}

export function canBoard(state: PlayerState) {
  return (
    !state.aboard &&
    state.phase === 'flying' &&
    state.position.distanceToSquared(state.shipPosition) <= BOARD_RANGE ** 2
  )
}

export function stunDuration(state: PlayerState) {
  return state.ejected ? EJECTION_DURATION : STUN_DURATION
}

/** The visible ejection arc above the collision plane. Follow the same
 * height with the camera, with no inherited rotation from the skeleton. */
export function ejectionLift(elapsed: number) {
  const t = Math.min(1, elapsed / 1.72)
  return 21.6 * t * (1 - t) ** 2
}

// The pilot starts at the cockpit seat. Preserve forward momentum through
// the windshield and keep a lateral component for a glancing rebound.
function eject(state: PlayerState, normal: THREE.Vector3, closing: number) {
  parkShip(state)
  state.hitHull = false
  state.shattered = state.ejected = true
  state.stunElapsed = 0
  state.phase = 'stunned'
  _c.crossVectors(WORLD_UP, state.forward)
  const side = normal.dot(_c) < 0 ? -1 : 1
  const speed = THREE.MathUtils.clamp(closing * 0.78, 19, 32)
  state.position.addScaledVector(state.forward, 2.2)
  state.velocity
    .copy(state.forward)
    .multiplyScalar(speed)
    .addScaledVector(_c, side * speed * 0.36)
  state.impact.copy(state.velocity).addScaledVector(WORLD_UP, 5)
}

/** Rebound in the rock's moving frame. Body spin is independent of heading. */
export function hitAsteroid(
  state: PlayerState,
  center: THREE.Vector3,
  velocity: THREE.Vector3
) {
  if (state.phase !== 'flying' || state.impactGrace > 0) return false
  _a.subVectors(state.position, center).setY(0)
  if (_a.lengthSq() < 1e-6) _a.copy(state.forward).negate()
  _a.normalize()
  const closing = Math.max(0, _b.subVectors(velocity, state.velocity).dot(_a))
  if (state.aboard) {
    eject(state, _a, closing)
    return true
  }
  state.hitHull = false
  const impulse = 5 + closing * 1.23
  state.impact.copy(_a).multiplyScalar(impulse)
  state.velocity.add(state.impact).multiplyScalar(0.78).clampLength(0, 17)
  state.ejected = false
  state.stunElapsed = 0
  state.phase = 'stunned'
  return true
}

export function stepStunned(
  state: PlayerState,
  dt: number,
  planets: readonly PlanetEntry[]
) {
  state.stunElapsed += dt
  _accel.set(0, 0, 0)
  integratePlane(state, dt, state.ejected ? 0.984 : 0.991)
  // Never force a landing or a respawn while the player has no controls.
  deflectFromHorizon(state)
  for (const planet of planets) {
    const limit = planet.data.radius + COLLISION_EXTRA + 0.25
    _a.subVectors(state.position, planet.group.position)
    if (_a.lengthSq() >= limit * limit) continue
    _a.normalize()
    state.position.copy(planet.group.position).addScaledVector(_a, limit)
    state.velocity.addScaledVector(
      _a,
      3 - 1.4 * Math.min(0, state.velocity.dot(_a))
    )
  }
  if (state.stunElapsed + 1e-8 >= stunDuration(state)) {
    state.phase = 'flying'
    state.impactGrace = IMPACT_GRACE
    state.ejected = false
    state.hitHull = false
  }
}

export function toggleVehicle(state: PlayerState) {
  if (state.phase !== 'flying') return
  if (state.aboard) {
    parkShip(state)
    // Step off the starboard hatch, keeping the ship at the actual exit point.
    _a.crossVectors(WORLD_UP, state.forward)
    if (_a.dot(state.position) < 0) _a.negate()
    state.position.addScaledVector(_a, 4.1)
    state.velocity.multiplyScalar(0.16)
    return
  }
  if (!canBoard(state)) return
  state.position.copy(state.shipPosition)
  state.velocity.copy(state.shipVelocity)
  state.shipVelocity.set(0, 0, 0)
  state.shipSpin = 0
  state.anchoredTo = null
  state.shattered = false
  state.aboard = true
}

/** Flight physics. May initiate a landing on collision. */
export function stepFlight(
  state: PlayerState,
  input: PlayerInput,
  dt: number,
  planets: readonly PlanetEntry[]
): void {
  turn(state, input, dt, TURN_RATE_FLY)

  state.impactGrace = Math.max(0, state.impactGrace - dt)
  const thrust = driveAxis(input)
  _accel.set(0, 0, 0)
  if (thrust) {
    const along = state.velocity.dot(state.forward)
    // Damp side slip so a turn also changes the direction of travel.
    _a.copy(state.velocity).addScaledVector(state.forward, -along)
    state.velocity.addScaledVector(_a, Math.expm1(-7 * dt))
    const braking = along * thrust < 0
    const power = thrust > 0 ? 1 : 0.7
    const force = braking ? 2.6 : power
    _accel
      .copy(state.forward)
      .multiplyScalar(thrust * (state.aboard ? 64 : ACCEL_FLY) * force)
  }
  integratePlane(state, dt, DRAG_TANG, !thrust)
  if (state.impactGrace > 0) deflectFromHorizon(state)

  // A controlled approach can dock. A fast head-on impact breaks the canopy.
  for (const p of planets) {
    _a.copy(state.position).sub(p.group.position)
    const d = _a.length()
    const minR =
      p.data.radius + (state.aboard ? SHIP_CLEARANCE : COLLISION_EXTRA)
    if (d < minR) {
      const d1 = d || 0.0001
      _a.multiplyScalar(1 / d1)
      state.position.copy(p.group.position).addScaledVector(_a, minR)
      const closing = -state.velocity.dot(_a)
      // An orbiting surface can sweep under a parked pilot. Keep clearance
      // without forcing a landing or launching the pilot a second time.
      if (!thrust && closing <= 0) continue
      if (state.aboard && closing > CRASH_SPEED && state.impactGrace <= 0) {
        eject(state, _a, closing)
        return
      }
      state.velocity.set(0, 0, 0)
      beginTransition(state, 'landed', p)
      break
    }
  }
}

/** Walking on the planet surface. Pins the player to `nearest`. */
export function stepLanded(
  state: PlayerState,
  input: PlayerInput,
  dt: number,
  nearest: PlanetEntry
): void {
  // Follow the planet as a rigid body: rotate the player's local offset by
  // the planet's self-spin and translate it by the orbital step, so the
  // surface never slides under the astronaut's feet.
  const dSpin = nearest.group.rotation.y - nearest.prevRotationY
  _a.copy(state.position).sub(nearest.prevPosition)
  _a.applyAxisAngle(WORLD_UP, dSpin)
  state.position.copy(nearest.group.position).add(_a)
  state.forward.applyAxisAngle(WORLD_UP, dSpin)
  state.up.applyAxisAngle(WORLD_UP, dSpin)

  turn(state, input, dt, TURN_RATE_LANDED)

  const walk = input.run ? WALK_SPEED * RUN_MULT : WALK_SPEED
  const moveScale = driveAxis(input) * (input.back ? 0.7 : 1)

  if (moveScale !== 0) {
    state.velocity.copy(state.forward).multiplyScalar(walk * moveScale)
    // Both stride length and cadence grow with the square root of speed.
    const cadence = Math.sqrt(walk * Math.abs(moveScale) * WALK_SPEED)
    state.stride += dt * cadence * STRIDE_RATE
  } else {
    state.velocity.set(0, 0, 0)
  }

  state.position.addScaledVector(state.velocity, dt)

  _a.copy(state.position).sub(nearest.group.position)
  const d = _a.length() || 0.0001
  _a.multiplyScalar(1 / d)
  state.position
    .copy(nearest.group.position)
    .addScaledVector(_a, nearest.data.radius + LAND_GAP)
  state.up.copy(_a)
  projectForwardOntoUp(state)
}

/** Animate land/takeoff lerp. Returns true when the transition finishes. */
export function stepTransition(state: PlayerState, dt: number): boolean {
  state.transitionElapsed += dt
  const t = THREE.MathUtils.clamp(
    state.transitionElapsed / TRANS_DURATION,
    0,
    1
  )
  const e = easeInOutCubic(t)

  // Track the (possibly moving) planet so the lerp target stays aligned
  // with its surface even while it orbits.
  if (state.transitionPlanet) {
    state.transitionToPos
      .copy(state.transitionPlanet.group.position)
      .add(state.transitionToOffset)
  }

  if (state.transitionPlanet && state.transitionTarget === 'flying') {
    // Follow the surface's curvature from a pole instead of cutting through it.
    const planet = state.transitionPlanet
    _a.copy(state.transitionToOffset)
      .normalize()
      .lerp(state.transitionFromUp, 1 - e)
      .normalize()
    state.position
      .copy(planet.group.position)
      .addScaledVector(
        _a,
        planet.data.radius + LAND_GAP + TAKEOFF_CLEARANCE * e
      )
  } else {
    state.position.lerpVectors(
      state.transitionFromPos,
      state.transitionToPos,
      e
    )
  }
  // Linear interpolation would collapse to the zero vector at the south pole.
  _turn.setFromUnitVectors(state.transitionFromUp, state.transitionToUp)
  _fraction.identity().slerp(_turn, e)
  state.up.copy(state.transitionFromUp).applyQuaternion(_fraction).normalize()
  state.forward.copy(state.transitionFromForward).applyQuaternion(_fraction)
  if (state.transitionTarget === 'flying') {
    // Face away from the surface at the end of the lift, without a heading
    // snap or any residual thrust once the pilot is back on the flight plane.
    _a.copy(state.transitionFromForward).applyQuaternion(_turn)
    _b.copy(state.transitionToOffset).normalize()
    const yaw = Math.atan2(_a.z * _b.x - _a.x * _b.z, _a.dot(_b))
    state.forward.applyAxisAngle(state.up, e * yaw)
  }
  projectForwardOntoUp(state)

  if (t < 1) return false

  state.phase = state.transitionTarget
  if (state.phase === 'landed' && state.transitionPlanet) {
    state.velocity.set(0, 0, 0)
    const p = state.transitionPlanet
    _a.copy(state.position).sub(p.group.position)
    const d = _a.length() || 0.0001
    _a.multiplyScalar(1 / d)
    state.position
      .copy(p.group.position)
      .addScaledVector(_a, p.data.radius + LAND_GAP)
    state.up.copy(_a)
  }
  state.transitionPlanet = null
  return true
}
