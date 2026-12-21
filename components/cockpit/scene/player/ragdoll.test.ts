import { describe, expect, test } from 'bun:test'
import { Euler, Quaternion, Vector3 } from 'three/webgpu'
import {
  Ragdoll,
  type RagdollObstacle,
  SUIT_SCALE,
} from '@/components/cockpit/scene/player/ragdoll'

const DT = 1 / 120
const RADII = [
  0.35, 0.23, 0.5, 0.16, 0.13, 0.15, 0.16, 0.13, 0.15, 0.17, 0.14, 0.17, 0.17,
  0.14, 0.17, 0.27,
]
const MASS = [
  0.28, 0.45, 0.38, 0.65, 1, 1, 0.65, 1, 1, 0.6, 0.8, 1, 0.6, 0.8, 1, 0.5,
].map((w) => 1 / w)
const TOTAL_MASS = MASS.reduce((sum, m) => sum + m, 0)
const ZERO = new Vector3(0, 0, 0)
const FAR_CENTER = new Vector3(0, -10000, 0)

function comVelocity(doll: Ragdoll, dt = DT) {
  const v = new Vector3()
  const d = new Vector3()
  for (let i = 0; i < doll.points.length; i++) {
    d.subVectors(doll.points[i]!, doll.previous[i]!).multiplyScalar(MASS[i]!)
    v.add(d)
  }
  return v.multiplyScalar(1 / (TOTAL_MASS * dt))
}

function comPosition(doll: Ragdoll) {
  const p = new Vector3()
  for (let i = 0; i < doll.points.length; i++) {
    p.addScaledVector(doll.points[i]!, MASS[i]!)
  }
  return p.multiplyScalar(1 / TOTAL_MASS)
}

function angularVelocityEstimate(doll: Ragdoll, dt = DT) {
  const right = new Vector3()
    .subVectors(doll.points[6]!, doll.points[3]!)
    .normalize()
  const up = new Vector3()
    .subVectors(doll.points[1]!, doll.points[0]!)
    .normalize()
  const front = new Vector3().crossVectors(right, up).normalize()
  const com = comPosition(doll)
  const vCom = comVelocity(doll, dt)
  const v = new Vector3()
  const r = new Vector3()
  // Solve L = sum m (r x v_rel) and rough inertia trace for a clean spin sign
  const L = new Vector3()
  const frameIds = [0, 1, 3, 6, 9, 12, 15]
  const inv = new Vector3()
  for (const i of frameIds) {
    r.subVectors(doll.points[i]!, com)
    v.subVectors(doll.points[i]!, doll.previous[i]!)
      .multiplyScalar(1 / dt)
      .sub(vCom)
    L.add(inv.crossVectors(r, v).multiplyScalar(MASS[i]!))
  }
  return new Vector3(L.dot(right), L.dot(up), L.dot(front))
}

function kneeAngles(doll: Ragdoll) {
  const p = doll.points
  const right = new Vector3().subVectors(p[6]!, p[3]!).normalize()
  const up = new Vector3().subVectors(p[1]!, p[0]!).normalize()
  const front = new Vector3().crossVectors(right, up).normalize()
  return [
    [9, 10, 11],
    [12, 13, 14],
  ].map(([hip, knee, foot]) => {
    const u = new Vector3().subVectors(p[knee!]!, p[hip!]!).normalize()
    const f = new Vector3().subVectors(p[foot!]!, p[knee!]!).normalize()
    const hinge = right.clone().addScaledVector(u, -right.dot(u))
    if (hinge.lengthSq() < 1e-6) {
      hinge.copy(front).addScaledVector(u, -front.dot(u))
    }
    hinge.normalize()
    const bendDir = new Vector3().crossVectors(hinge, u)
    return {
      flex: Math.atan2(f.dot(bendDir), f.dot(u)),
      lateral: f.dot(hinge),
    }
  })
}

function elbowAngles(doll: Ragdoll) {
  const p = doll.points
  const right = new Vector3().subVectors(p[6]!, p[3]!).normalize()
  const up = new Vector3().subVectors(p[1]!, p[0]!).normalize()
  const front = new Vector3().crossVectors(right, up).normalize()
  return [
    { root: 3, mid: 4, tip: 5, side: -1 },
    { root: 6, mid: 7, tip: 8, side: 1 },
  ].map(({ root, mid, tip, side }) => {
    const u = new Vector3().subVectors(p[mid]!, p[root]!).normalize()
    const f = new Vector3().subVectors(p[tip]!, p[mid]!).normalize()
    const pref = front.clone().addScaledVector(right, -side * 0.22)
    const bendDir = pref.addScaledVector(u, -pref.dot(u))
    if (bendDir.lengthSq() < 1e-6) {
      bendDir
        .copy(right)
        .multiplyScalar(-side)
        .addScaledVector(u, side * right.dot(u))
    }
    bendDir.normalize()
    const hinge = new Vector3().crossVectors(u, bendDir)
    return {
      flex: Math.atan2(f.dot(bendDir), f.dot(u)),
      lateral: f.dot(hinge),
    }
  })
}

describe('ragdoll physics', () => {
  test('preserves 16 indices, orientation basis and jetpack back axis', () => {
    const rot = new Quaternion().setFromEuler(new Euler(0.25, -0.7, 0.15))
    const pos = new Vector3(3, 4, -5)
    const doll = new Ragdoll(pos, rot, ZERO, DT)
    expect(SUIT_SCALE).toBe(0.62)
    expect(doll.points).toHaveLength(16)
    expect(doll.previous).toHaveLength(16)

    const out = new Quaternion()
    doll.orientation(out)
    expect(Math.abs(out.dot(rot))).toBeCloseTo(1, 6)

    const right = new Vector3(1, 0, 0).applyQuaternion(out)
    const up = new Vector3(0, 1, 0).applyQuaternion(out)
    const front = new Vector3(0, 0, 1).applyQuaternion(out)
    const jetpackDir = new Vector3()
      .subVectors(doll.points[15]!, doll.points[0]!)
      .normalize()
    // Jetpack particle 15 must sit on -Z (opposite visor +Z front) in model space.
    expect(jetpackDir.dot(front)).toBeCloseTo(-1, 6)
    expect(jetpackDir.dot(right)).toBeCloseTo(0, 6)
    expect(jetpackDir.dot(up)).toBeCloseTo(0, 6)
  })

  test('initial spin is deterministic and depends on impact direction and speed', () => {
    const rot = new Quaternion()
    const pos = new Vector3(0, 0, 0)
    const a = new Ragdoll(pos, rot, new Vector3(12, 0, -4), DT)
    const b = new Ragdoll(pos, rot, new Vector3(12, 0, -4), DT)
    for (let i = 0; i < 90; i++) {
      a.step(DT, ZERO, FAR_CENTER, 1, ZERO)
      b.step(DT, ZERO, FAR_CENTER, 1, ZERO)
    }
    for (let i = 0; i < 16; i++) {
      expect(a.points[i]!.distanceTo(b.points[i]!)).toBe(0)
    }

    const still = new Ragdoll(pos, rot, ZERO, DT)
    expect(angularVelocityEstimate(still).length()).toBeCloseTo(0, 8)

    const slow = angularVelocityEstimate(
      new Ragdoll(pos, rot, new Vector3(0, 0, 3), DT)
    )
    const fast = angularVelocityEstimate(
      new Ragdoll(pos, rot, new Vector3(0, 0, 16), DT)
    )
    expect(fast.length()).toBeGreaterThan(slow.length())

    const pushRight = angularVelocityEstimate(
      new Ragdoll(pos, rot, new Vector3(10, 0, 0), DT)
    )
    const pushLeft = angularVelocityEstimate(
      new Ragdoll(pos, rot, new Vector3(-10, 0, 0), DT)
    )
    // Opposite lateral pushes produce opposite roll torques around Z.
    expect(pushRight.z).toBeLessThan(-1)
    expect(pushLeft.z).toBeGreaterThan(1)

    const pushFwd = angularVelocityEstimate(
      new Ragdoll(pos, rot, new Vector3(0, 0, 10), DT)
    )
    const pushBack = angularVelocityEstimate(
      new Ragdoll(pos, rot, new Vector3(0, 0, -10), DT)
    )
    // Opposite fore/aft pushes produce opposite pitch torques around X.
    expect(pushFwd.x).toBeGreaterThan(1)
    expect(pushBack.x).toBeLessThan(-1)
  })

  test('preserves linear velocity in free space without artificial damping', () => {
    const momentum = new Vector3(9.5, -3.2, 6.1)
    const doll = new Ragdoll(new Vector3(), new Quaternion(), momentum, DT)
    expect(comVelocity(doll).distanceTo(momentum)).toBeLessThan(1e-6)

    for (let i = 0; i < 300; i++) {
      doll.step(DT, ZERO, FAR_CENTER, 1, ZERO)
    }
    const after = comVelocity(doll)
    expect(after.distanceTo(momentum)).toBeLessThan(1e-5)

    // Constant gravity matches kinematic acceleration v0 + g * t.
    const g = new Vector3(0, -5, 0)
    const falling = new Ragdoll(new Vector3(), new Quaternion(), momentum, DT)
    for (let i = 0; i < 120; i++) {
      falling.step(DT, g, FAR_CENTER, 1, ZERO)
    }
    const expected = momentum.clone().addScaledVector(g, 120 * DT)
    expect(comVelocity(falling).distanceTo(expected)).toBeLessThan(1e-4)
  })

  test('shows inertial joint collapse while limiting knee and elbow flexion in torso frame', () => {
    const doll = new Ragdoll(
      new Vector3(0, 62, 0),
      new Quaternion(),
      new Vector3(14, -12, 8),
      DT
    )
    const center = new Vector3(0, 0, 0)
    const gravity = new Vector3(0, -11, 0)
    const upperArmLen = doll.points[3]!.distanceTo(doll.points[4]!)
    const forearmLen = doll.points[4]!.distanceTo(doll.points[5]!)
    const thighLen = doll.points[9]!.distanceTo(doll.points[10]!)
    const shinLen = doll.points[10]!.distanceTo(doll.points[11]!)
    const headBaseLen = doll.points[1]!.distanceTo(doll.points[2]!)

    let maxKneeFlex = 0
    let maxElbowFlex = 0
    for (let i = 0; i < 360; i++) {
      doll.step(DT, gravity, center, 56, ZERO)
      for (const p of doll.points) {
        expect(Number.isFinite(p.x)).toBe(true)
        expect(Number.isFinite(p.y)).toBe(true)
        expect(Number.isFinite(p.z)).toBe(true)
      }
      expect(doll.points[3]!.distanceTo(doll.points[4]!)).toBeCloseTo(
        upperArmLen,
        2
      )
      expect(doll.points[4]!.distanceTo(doll.points[5]!)).toBeCloseTo(
        forearmLen,
        2
      )
      expect(doll.points[9]!.distanceTo(doll.points[10]!)).toBeCloseTo(
        thighLen,
        2
      )
      expect(doll.points[10]!.distanceTo(doll.points[11]!)).toBeCloseTo(
        shinLen,
        2
      )
      expect(doll.points[1]!.distanceTo(doll.points[2]!)).toBeCloseTo(
        headBaseLen,
        2
      )

      for (const knee of kneeAngles(doll)) {
        // Knees must not hyperextend forward toward visor (+Z) or fold past limit.
        expect(knee.flex).toBeGreaterThan(-0.08)
        expect(knee.flex).toBeLessThan(2.28)
        expect(Math.abs(knee.lateral)).toBeLessThan(0.24)
        maxKneeFlex = Math.max(maxKneeFlex, knee.flex)
      }
      for (const elbow of elbowAngles(doll)) {
        // Elbows flex forward toward chest (+Z) and stay within plausible range.
        expect(elbow.flex).toBeGreaterThan(-0.05)
        expect(elbow.flex).toBeLessThan(2.35)
        expect(Math.abs(elbow.lateral)).toBeLessThan(0.32)
        maxElbowFlex = Math.max(maxElbowFlex, elbow.flex)
      }
    }
    // Joints must visibly give way during tumble and ground impacts.
    expect(maxKneeFlex).toBeGreaterThan(0.45)
    expect(maxElbowFlex).toBeGreaterThan(0.55)
  })

  test('bounces elastically on hard impact and then settles stably on the planet', () => {
    const radius = 56
    const center = new Vector3(0, 0, 0)
    const gravity = new Vector3(0, -11, 0)
    const doll = new Ragdoll(
      new Vector3(0, radius + 1.1, 0),
      new Quaternion(),
      new Vector3(0, -18, 0),
      DT
    )
    let peakUpward = 0
    for (let i = 0; i < 60; i++) {
      doll.step(DT, gravity, center, radius, ZERO)
      peakUpward = Math.max(peakUpward, comVelocity(doll).y)
      for (let k = 0; k < 16; k++) {
        expect(doll.points[k]!.distanceTo(center)).toBeGreaterThanOrEqual(
          radius + RADII[k]! - 1e-4
        )
      }
    }
    expect(peakUpward).toBeGreaterThan(1.5)

    // Let the pilot bounce, roll and settle for 5 seconds total.
    for (let i = 0; i < 540; i++) {
      doll.step(DT, gravity, center, radius, ZERO)
      for (let k = 0; k < 16; k++) {
        expect(doll.points[k]!.distanceTo(center)).toBeGreaterThanOrEqual(
          radius + RADII[k]! - 1e-4
        )
      }
    }
    const settledPos = doll.points.map((p) => p.clone())
    for (let i = 0; i < 120; i++) {
      doll.step(DT, gravity, center, radius, ZERO)
    }
    let maxDrift = 0
    for (let k = 0; k < 16; k++) {
      maxDrift = Math.max(maxDrift, doll.points[k]!.distanceTo(settledPos[k]!))
    }
    expect(maxDrift).toBeLessThan(0.05)
    expect(comVelocity(doll).length()).toBeLessThan(0.08)
  })

  test('rides a moving planet surface without drifting off', () => {
    const radius = 56
    const center = new Vector3(0, 0, 0)
    const groundSpeed = new Vector3(6, 0, -2)
    const gravity = new Vector3(0, -11, 0)
    const doll = new Ragdoll(
      new Vector3(0, radius + 1.0, 0),
      new Quaternion(),
      groundSpeed.clone(),
      DT
    )
    for (let i = 0; i < 240; i++) {
      center.addScaledVector(groundSpeed, DT)
      doll.step(DT, gravity, center, radius, groundSpeed)
    }
    const relVel = comVelocity(doll).sub(groundSpeed)
    expect(relVel.length()).toBeLessThan(0.35)
    for (let k = 0; k < 16; k++) {
      expect(doll.points[k]!.distanceTo(center)).toBeGreaterThanOrEqual(
        radius + RADII[k]! - 1e-4
      )
    }
  })

  test('collides points with planet-relative cylinder obstacles and blocks trunk tunneling', () => {
    const radius = 56
    const center = new Vector3(0, 0, 0)
    const trunkAxis = new Vector3(0, 1, 0)
    const obstacle: RagdollObstacle = {
      axis: trunkAxis,
      radius: 0.7,
      height: 5,
    }
    const obstacles: readonly RagdollObstacle[] = [obstacle]

    // Launch straight along -X into a trunk positioned at the north pole.
    const doll = new Ragdoll(
      new Vector3(2.4, radius + 1.4, 0),
      new Quaternion(),
      new Vector3(-18, 0, 0),
      DT
    )
    for (let i = 0; i < 120; i++) {
      doll.step(DT, ZERO, center, radius, ZERO, obstacles)
      for (let k = 0; k < 16; k++) {
        const rel = doll.points[k]!.clone().sub(center)
        const along = rel.dot(trunkAxis)
        if (
          along >= radius - 1 &&
          along <= radius + obstacle.height + RADII[k]!
        ) {
          const radial = rel.addScaledVector(trunkAxis, -along).length()
          expect(radial).toBeGreaterThanOrEqual(
            obstacle.radius + RADII[k]! - 0.02
          )
        }
      }
    }
    // Must stay on the +X side of the trunk rather than passing through it.
    expect(doll.points[0]!.x).toBeGreaterThan(0.4)

    // Fast narrow-trunk anti-tunneling check.
    const thinTrunk: RagdollObstacle = {
      axis: trunkAxis,
      radius: 0.2,
      height: 5,
    }
    const fast = new Ragdoll(
      new Vector3(1.1, radius + 1.4, 0),
      new Quaternion(),
      new Vector3(-90, 0, 0),
      DT
    )
    for (let i = 0; i < 3; i++) {
      fast.step(DT, ZERO, center, radius, ZERO, [thinTrunk])
    }
    expect(fast.points[0]!.x).toBeGreaterThan(0.35)
    expect(comVelocity(fast).x).toBeGreaterThan(0)
  })

  test('supports landing on top of a short cylinder obstacle', () => {
    const radius = 56
    const center = new Vector3(0, 0, 0)
    const column: RagdollObstacle = {
      axis: new Vector3(0, 1, 0),
      radius: 1.5,
      height: 2,
    }
    const doll = new Ragdoll(
      new Vector3(0, radius + 3.6, 0),
      new Quaternion(),
      new Vector3(0, -10, 0),
      DT
    )
    for (let i = 0; i < 360; i++) {
      doll.step(DT, new Vector3(0, -11, 0), center, radius, ZERO, [column])
      for (let k = 0; k < 16; k++) {
        expect(doll.points[k]!.y).toBeGreaterThanOrEqual(
          radius + column.height + RADII[k]! - 0.03
        )
      }
    }
  })
})
