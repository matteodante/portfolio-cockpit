import { Matrix4, type Quaternion, Vector3 as V } from 'three/webgpu'

// Particle centers in the pilot's bind pose. In model space, +X is
// right, +Y is up, +Z is front (visor/chest) and -Z is back (jetpack at 15).
export const SUIT_SCALE = 0.62
const COUNT = 16
const ITERATIONS = 10
const MAX_SPIN = 9.5
const MAX_WHIP = 3.5

const pose = [
  [0, 0, 0],
  [0, 0.54, 0],
  [0, 1.08, 0],
  [-0.57, 0.31, 0],
  [-0.7, -0.15, 0],
  [-0.76, -0.65, 0.1],
  [0.57, 0.31, 0],
  [0.7, -0.15, 0],
  [0.76, -0.65, 0.1],
  [-0.28, -0.45, 0],
  [-0.28, -0.94, 0],
  [-0.28, -1.34, 0.06],
  [0.28, -0.45, 0],
  [0.28, -0.94, 0],
  [0.28, -1.34, 0.06],
  [0, 0, -0.48],
] as const
const invMass = [
  0.28, 0.45, 0.38, 0.65, 1, 1, 0.65, 1, 1, 0.6, 0.8, 1, 0.6, 0.8, 1, 0.5,
]
const mass = invMass.map((w) => 1 / w)
const totalMass = mass.reduce((sum, m) => sum + m, 0)
const whipLag = [
  0, 0, 0.2, 0, 0.16, 0.32, 0, 0.16, 0.32, 0, 0.14, 0.28, 0, 0.14, 0.28, 0,
]
const FRAME_IDS = [0, 1, 3, 6, 9, 12, 15] as const
const LIMB_ROOTS = [
  { root: 3, mid: 4, tip: 5, side: -1, isLeg: false },
  { root: 6, mid: 7, tip: 8, side: 1, isLeg: false },
  { root: 9, mid: 10, tip: 11, side: -1, isLeg: true },
  { root: 12, mid: 13, tip: 14, side: 1, isLeg: true },
] as const

const KNEE_MAX_FLEX = 2.15
const KNEE_MAX_LATERAL = 0.14
const ELBOW_MIN_FLEX = 0.04
const ELBOW_MAX_FLEX = 2.22
const ELBOW_MAX_LATERAL = 0.22

function clamp(value: number, min: number, max: number) {
  if (value < min) return min
  if (value > max) return max
  return value
}

export class Ragdoll {
  readonly points: V[]
  readonly previous: V[]
  private readonly links: { a: number; b: number; min: number; max: number }[] =
    []
  private readonly limbLengths = new Float64Array(4)
  private readonly delta = new V()
  private readonly velocity = new V()
  private readonly right = new V()
  private readonly up = new V()
  private readonly front = new V()
  private readonly basis = new Matrix4()
  private readonly vecA = new V()
  private readonly vecB = new V()
  private readonly vecC = new V()
  private readonly hinge = new V()
  private readonly bendDir = new V()
  private readonly target = new V()
  age = 0

  constructor(
    position: V,
    rotation: Quaternion,
    momentum: V,
    dt: number,
    animatedPose?: readonly { i: number; j: number; direction: V }[]
  ) {
    this.points = pose.map(([x, y, z]) =>
      new V(x, y, z)
        .multiplyScalar(SUIT_SCALE)
        .applyQuaternion(rotation)
        .add(position)
    )

    // Retain the solver's segment lengths while transferring the current
    // bone directions, working from shoulders/hips out to the extremities.
    if (animatedPose) {
      const lengths = animatedPose.map(({ i, j }) =>
        this.points[i]!.distanceTo(this.points[j]!)
      )
      animatedPose.forEach(({ i, j, direction }, k) => {
        this.points[j]!.copy(this.points[i]!).addScaledVector(
          direction,
          lengths[k]!
        )
      })
    }

    // Compute the true center of mass so initial spin adds zero linear drift.
    const com = new V()
    for (let i = 0; i < COUNT; i++) {
      com.addScaledVector(this.points[i]!, mass[i]!)
    }
    com.multiplyScalar(1 / totalMass)

    // Derive a deterministic initial angular velocity from impact direction
    // and speed in the pilot's local frame (+Z front, -Z back/jetpack).
    const invRot = rotation.clone().invert()
    const localMom = momentum.clone().applyQuaternion(invRot)
    const speed = localMom.length()
    const spin = new V()
    if (speed > 1e-6) {
      const nx = localMom.x / speed
      const ny = localMom.y / speed
      const nz = localMom.z / speed
      const pitch = nz * 0.92 + Math.abs(ny) * 0.58
      const yaw = nx * 0.34 - nz * 0.24 + ny * 0.16
      const roll = -nx * 0.92 + ny * 0.22
      spin.set(pitch, yaw, roll)
      if (spin.lengthSq() > 1e-8) {
        const spinRate = Math.min(
          MAX_SPIN,
          0.42 * speed + 1.4 * Math.sqrt(speed)
        )
        spin.normalize().multiplyScalar(spinRate).applyQuaternion(rotation)
      }
    }

    // Extremities lag behind the torso impulse while preserving total linear
    // momentum so joints visibly give way with inertia on frame one.
    const whips = Array.from({ length: COUNT }, () => new V())
    if (speed > 1e-6) {
      const whipMag = Math.min(MAX_WHIP, speed * (animatedPose ? 0.35 : 0.22))
      const invSpeed = -whipMag / speed
      const avgWhip = new V()
      for (let i = 0; i < COUNT; i++) {
        const lag = whipLag[i]!
        if (lag > 0) {
          whips[i]!.copy(momentum).multiplyScalar(invSpeed * lag)
          avgWhip.addScaledVector(whips[i]!, mass[i]!)
        }
      }
      avgWhip.multiplyScalar(1 / totalMass)
      for (let i = 0; i < COUNT; i++) {
        whips[i]!.sub(avgWhip)
      }
    }

    const v = new V()
    this.previous = this.points.map((p, i) => {
      v.crossVectors(spin, this.delta.subVectors(p, com))
        .add(momentum)
        .add(whips[i]!)
      return p.clone().addScaledVector(v, -dt)
    })

    const bone = (a: number, b: number) => {
      const length = this.points[a]!.distanceTo(this.points[b]!)
      this.links.push({ a, b, min: length, max: length })
    }
    const minDist = (a: number, b: number, min: number) =>
      this.links.push({ a, b, min, max: Number.POSITIVE_INFINITY })

    // Tie the torso, pelvis and jetpack together as one rigid frame.
    for (const a of FRAME_IDS) {
      for (const b of FRAME_IDS) {
        if (a < b) bone(a, b)
      }
    }
    bone(1, 2)

    for (const [idx, { root, mid, tip }] of LIMB_ROOTS.entries()) {
      bone(root, mid)
      bone(mid, tip)
      this.limbLengths[idx] = this.points[mid]!.distanceTo(this.points[tip]!)
      // Keep elbows/knees and hands/boots outside torso, head and jetpack.
      minDist(0, mid, 0.3)
      minDist(0, tip, 0.34)
      minDist(15, mid, 0.3)
      minDist(15, tip, 0.34)
    }
    // Keep hands clear of helmet and feet clear of helmet.
    minDist(2, 5, 0.42)
    minDist(2, 8, 0.42)
    minDist(2, 11, 0.56)
    minDist(2, 14, 0.56)
    // Prevent knees, boots and hands from clipping through each other.
    minDist(10, 13, 0.25)
    minDist(11, 14, 0.3)
    minDist(10, 14, 0.26)
    minDist(13, 11, 0.26)
    minDist(5, 8, 0.26)
  }

  private computeTorsoBasis() {
    const p = this.points
    this.right.subVectors(p[6]!, p[3]!).normalize()
    this.up.subVectors(p[1]!, p[0]!).normalize()
    // +Z is front (visor/chest), -Z is back (jetpack at index 15).
    this.front.crossVectors(this.right, this.up).normalize()
    this.up.crossVectors(this.front, this.right)
  }

  private movePairToward(
    a: number,
    b: number,
    targetX: number,
    targetY: number,
    targetZ: number
  ) {
    const pa = this.points[a]!
    const pb = this.points[b]!
    const wa = invMass[a]!
    const wb = invMass[b]!
    const invSum = 1 / (wa + wb)
    const ex = pb.x - targetX
    const ey = pb.y - targetY
    const ez = pb.z - targetZ
    const ka = wa * invSum
    const kb = wb * invSum
    pa.x += ex * ka
    pa.y += ey * ka
    pa.z += ez * ka
    pb.x -= ex * kb
    pb.y -= ey * kb
    pb.z -= ez * kb
  }

  private applyConeConstraint(
    a: number,
    b: number,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    side = 1
  ) {
    const pa = this.points[a]!
    const pb = this.points[b]!
    const d = this.vecA.subVectors(pb, pa)
    const len = d.length()
    if (len < 1e-7) return
    const invLen = 1 / len
    const lx = d.dot(this.right) * invLen * side
    const ly = d.dot(this.up) * invLen
    const lz = d.dot(this.front) * invLen
    const cx = clamp(lx, minX, maxX)
    const cy = clamp(ly, minY, maxY)
    const cz = clamp(lz, minZ, maxZ)
    if (cx === lx && cy === ly && cz === lz) return
    const cLen = Math.hypot(cx, cy, cz)
    if (cLen < 1e-7) return
    const s = len / cLen
    this.target
      .copy(pa)
      .addScaledVector(this.right, cx * side * s)
      .addScaledVector(this.up, cy * s)
      .addScaledVector(this.front, cz * s)
    this.movePairToward(a, b, this.target.x, this.target.y, this.target.z)
  }

  private applyLimbHinge(
    root: number,
    mid: number,
    tip: number,
    side: number,
    isLeg: boolean,
    distalLength: number
  ) {
    const pRoot = this.points[root]!
    const pMid = this.points[mid]!
    const pTip = this.points[tip]!
    const u = this.vecA.subVectors(pMid, pRoot)
    if (u.lengthSq() < 1e-12) return
    u.normalize()
    const f = this.vecB.subVectors(pTip, pMid)
    if (f.lengthSq() < 1e-12) return
    f.normalize()

    const hinge = this.hinge
    const bendDir = this.bendDir
    if (isLeg) {
      // Knees hinge around torso right (+X) and flex strictly backward toward
      // the jetpack (-Z when standing straight).
      const rDotU = this.right.dot(u)
      hinge.copy(this.right).addScaledVector(u, -rDotU)
      if (hinge.lengthSq() < 1e-6) {
        const fDotU = this.front.dot(u)
        hinge.copy(this.front).addScaledVector(u, -fDotU)
      }
      hinge.normalize()
      bendDir.crossVectors(hinge, u)
    } else {
      // Elbows flex forward toward the chest (+Z) and slightly inward across
      // the torso; projecting preferred bend onto u-perp avoids singularities
      // when the arm swings straight out sideways or forward.
      this.vecC.copy(this.front).addScaledVector(this.right, -side * 0.22)
      const pDotU = this.vecC.dot(u)
      bendDir.copy(this.vecC).addScaledVector(u, -pDotU)
      if (bendDir.lengthSq() < 1e-6) {
        const rDotU = this.right.dot(u)
        bendDir
          .copy(this.right)
          .multiplyScalar(-side)
          .addScaledVector(u, side * rDotU)
      }
      bendDir.normalize()
      hinge.crossVectors(u, bendDir)
    }

    const sH = f.dot(hinge)
    const sU = f.dot(u)
    const sB = f.dot(bendDir)
    const theta = Math.atan2(sB, sU)
    const minFlex = isLeg ? 0 : ELBOW_MIN_FLEX
    const maxFlex = isLeg ? KNEE_MAX_FLEX : ELBOW_MAX_FLEX
    const maxLat = isLeg ? KNEE_MAX_LATERAL : ELBOW_MAX_LATERAL
    const clampedTheta = clamp(theta, minFlex, maxFlex)
    const clampedH = clamp(sH, -maxLat, maxLat)
    if (clampedTheta === theta && clampedH === sH) return

    const scalePlane = Math.sqrt(Math.max(0, 1 - clampedH * clampedH))
    const cosT = Math.cos(clampedTheta) * scalePlane
    const sinT = Math.sin(clampedTheta) * scalePlane
    this.target
      .copy(pMid)
      .addScaledVector(u, cosT * distalLength)
      .addScaledVector(bendDir, sinT * distalLength)
      .addScaledVector(hinge, clampedH * distalLength)
    this.movePairToward(mid, tip, this.target.x, this.target.y, this.target.z)
  }

  private applyJointLimits() {
    this.computeTorsoBasis()
    // Neck cone: deeper forward slump than backward tilt so helmet clears pack.
    this.applyConeConstraint(1, 2, -0.74, 0.74, 0.52, 1, -0.62, 0.85)
    // Shoulders and hips in torso space.
    for (let idx = 0; idx < LIMB_ROOTS.length; idx++) {
      const { root, mid, tip, side, isLeg } = LIMB_ROOTS[idx]!
      if (isLeg) {
        this.applyConeConstraint(
          root,
          mid,
          -0.34,
          0.85,
          -1,
          0.42,
          -0.7,
          1,
          side
        )
      } else {
        const d = this.vecA.subVectors(this.points[mid]!, this.points[root]!)
        const uz = d.lengthSq() > 1e-12 ? d.dot(this.front) / d.length() : 0
        const minLat = uz < 0 ? -0.65 + 0.45 * -uz : -0.65
        this.applyConeConstraint(root, mid, minLat, 1, -1, 1, -0.78, 1, side)
      }
      this.applyLimbHinge(root, mid, tip, side, isLeg, this.limbLengths[idx]!)
    }
  }

  step(dt: number) {
    if (dt <= 0) return
    this.age += dt

    // No artificial linear damping in free space: preserve exact momentum.
    for (let i = 0; i < COUNT; i++) {
      const p = this.points[i]!
      const old = this.previous[i]!
      this.velocity.subVectors(p, old)
      old.copy(p)
      p.add(this.velocity)
    }

    for (let iteration = 0; iteration < ITERATIONS; iteration++) {
      for (const { a, b, min, max } of this.links) {
        const p = this.points[a]!
        const q = this.points[b]!
        const d = this.delta.subVectors(q, p).length()
        if (d < 1e-7 || (d >= min && d <= max)) continue
        const wa = invMass[a]!
        const wb = invMass[b]!
        const targetLen = d < min ? min : max
        this.delta.multiplyScalar((d - targetLen) / (d * (wa + wb)))
        p.addScaledVector(this.delta, wa)
        q.addScaledVector(this.delta, -wb)
      }
      this.applyJointLimits()
    }
  }

  orientation(out: Quaternion, p: readonly V[] = this.points) {
    const right = this.right.subVectors(p[6]!, p[3]!).normalize()
    const up = this.up.subVectors(p[1]!, p[0]!).normalize()
    // +Z is visor/chest (front), -Z is jetpack (back, particle 15).
    const front = this.front.crossVectors(right, up).normalize()
    up.crossVectors(front, right)
    return out.setFromRotationMatrix(this.basis.makeBasis(right, up, front))
  }
}
