import * as THREE from 'three/webgpu'

import {
  counterImageVertex,
  gravityVertex,
} from '@/components/cockpit/scene/blackhole/gravity'
import { createRockMaterial } from '@/components/cockpit/scene/three/planet-materials'

type AsteroidsOptions = {
  volume: THREE.Data3DTexture
  count?: number
  innerRadius?: number
  outerRadius?: number
}

type AsteroidState = {
  r: number
  // Orthonormal basis of the orbital plane, in world coords.
  u: THREE.Vector3
  v: THREE.Vector3
  phase: number
  angularSpeed: number
  scale: number
  spinAxis: THREE.Vector3
  spinSpeed: number
  // Local tumbling quaternion, advanced each frame.
  spin: THREE.Quaternion
  // One simulation position drives rendering, collisions and flyby audio.
  position: THREE.Vector3
}

export type AsteroidsBundle = {
  mesh: THREE.InstancedMesh
  update(dt: number): void
  /** Returns the stable simulation index hit by a sphere at `pos` with `radius`, or -1. */
  checkCollision(
    pos: THREE.Vector3,
    radius: number,
    closest?: THREE.Vector3
  ): number
  disturbGas(
    disturb: (
      position: THREE.Vector3,
      velocity: THREE.Vector3,
      radius: number
    ) => void
  ): void
  getPosition(idx: number, target: THREE.Vector3): THREE.Vector3
  getVelocity(idx: number, target: THREE.Vector3): THREE.Vector3
  dispose(): void
}

// Hash-based radial displacement seeded by the icosphere unit direction,
// so duplicated-per-face vertices keep identical displacement (no seams).
function rockyDisplace(geometry: THREE.BufferGeometry, amount = 0.35): void {
  const pos = geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    // Seeded by raw position — identical for all faces sharing this corner.
    const h = Math.abs(
      Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
    )
    const n = h - Math.floor(h)
    const f = 1 + (n - 0.5) * amount * 2
    pos.setXYZ(i, x * f, y * f, z * f)
  }
  pos.needsUpdate = true
  geometry.computeVertexNormals()
}

function buildAsteroidGeometry(): THREE.BufferGeometry {
  // Detail 1 = 80 faces; enough rocky silhouette without overdraw for 50 instances.
  const geo = new THREE.IcosahedronGeometry(1, 1)
  rockyDisplace(geo, 0.29)
  return geo
}

function randomOrbitBasis(
  state: AsteroidState,
  rng: () => number,
  tiltSpread: number
): void {
  // Tilt axis: mostly near the disc plane (y≈1) but with scatter, so some
  // asteroids arrive from above/below and can surprise the player.
  const tilt = (rng() - 0.5) * tiltSpread
  const yaw = rng() * Math.PI * 2
  const nx = Math.sin(tilt) * Math.cos(yaw)
  const ny = Math.cos(tilt)
  const nz = Math.sin(tilt) * Math.sin(yaw)
  const normal = new THREE.Vector3(nx, ny, nz).normalize()

  // Pick any vector not parallel to normal to derive u.
  const ref =
    Math.abs(normal.y) < 0.9
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0)
  state.u.copy(ref).cross(normal).normalize()
  state.v.copy(normal).cross(state.u).normalize()
}

function seededRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0xffffffff
  }
}

const _m = new THREE.Matrix4()
const _scaleV = new THREE.Vector3()
const _qStep = new THREE.Quaternion()
const _zero = new THREE.Vector3(0, 0, 0)

export function createAsteroids(
  scene: THREE.Scene,
  opts: AsteroidsOptions
): AsteroidsBundle {
  const count = opts.count ?? 50
  const innerRadius = opts.innerRadius ?? 12
  const outerRadius = opts.outerRadius ?? 60

  const geometry = buildAsteroidGeometry()
  const material = createRockMaterial(opts.volume)
  material.vertexNode = gravityVertex
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.frustumCulled = false
  mesh.castShadow = false
  mesh.receiveShadow = false
  // Both gravitational images read the same instance transforms.
  const secondary = material.clone()
  secondary.vertexNode = counterImageVertex
  secondary.side = THREE.DoubleSide
  const arc = new THREE.InstancedMesh(geometry, secondary, count)
  arc.instanceMatrix = mesh.instanceMatrix
  arc.frustumCulled = false
  scene.add(mesh, arc)

  const rng = seededRng(1337)
  const states: AsteroidState[] = []
  for (let i = 0; i < count; i++) {
    const s: AsteroidState = {
      r: innerRadius + rng() * (outerRadius - innerRadius),
      u: new THREE.Vector3(),
      v: new THREE.Vector3(),
      phase: rng() * Math.PI * 2,
      angularSpeed: 0,
      scale: 0.5 + rng() * 1.6,
      spinAxis: new THREE.Vector3(
        rng() - 0.5,
        rng() - 0.5,
        rng() - 0.5
      ).normalize(),
      spinSpeed: (rng() - 0.5) * 1.6,
      spin: new THREE.Quaternion(),
      position: new THREE.Vector3(),
    }
    // A constant tangential speed makes the inner orbits turn faster.
    s.angularSpeed = (rng() < 0.5 ? 1 : -1) * (7.6 / s.r)
    randomOrbitBasis(s, rng, i % 3 === 0 ? 0.1 : 0.9)
    states.push(s)
  }

  const writeMatrix = (state: AsteroidState, index: number): void => {
    const c = Math.cos(state.phase)
    const s = Math.sin(state.phase)
    state.position
      .copy(state.u)
      .multiplyScalar(c * state.r)
      .addScaledVector(state.v, s * state.r)
    _scaleV.setScalar(state.scale)
    _m.compose(state.position, state.spin, _scaleV)
    mesh.setMatrixAt(index, _m)
  }

  // Seed the first frame so nothing pops from the origin on first render.
  states.forEach(writeMatrix)
  mesh.instanceMatrix.needsUpdate = true

  const velocity = new THREE.Vector3()
  return {
    mesh,
    disturbGas(disturb) {
      for (let i = 0; i < count; i++) {
        const rock = states[i]!
        disturb(rock.position, this.getVelocity(i, velocity), rock.scale)
      }
    },
    update(dt) {
      for (let i = 0; i < count; i++) {
        const st = states[i] as AsteroidState
        st.phase += st.angularSpeed * dt
        _qStep.setFromAxisAngle(st.spinAxis, st.spinSpeed * dt)
        st.spin.multiplyQuaternions(_qStep, st.spin)
        writeMatrix(st, i)
      }
      mesh.instanceMatrix.needsUpdate = true
    },
    checkCollision(pos, playerRadius, closest) {
      let nearestSq = Number.POSITIVE_INFINITY
      for (let i = 0; i < count; i++) {
        const st = states[i] as AsteroidState
        const sum = st.scale + playerRadius
        const distSq = st.position.distanceToSquared(pos)
        if (distSq < sum * sum) {
          closest?.copy(st.position)
          return i
        }
        // Reuse the collision scan for the sound of the nearest flyby.
        if (closest && distSq < nearestSq) {
          nearestSq = distSq
          closest.copy(st.position)
        }
      }
      return -1
    },
    getPosition(idx, target) {
      return target.copy(states[idx]?.position ?? _zero)
    },
    getVelocity(idx, target) {
      const st = states[idx]
      if (!st) return target.copy(_zero)
      return target
        .copy(st.v)
        .multiplyScalar(Math.cos(st.phase))
        .addScaledVector(st.u, -Math.sin(st.phase))
        .multiplyScalar(st.r * st.angularSpeed)
    },
    dispose() {
      scene.remove(mesh, arc)
      arc.dispose()
      secondary.dispose()
      geometry.dispose()
      material.dispose()
      mesh.dispose()
    },
  }
}
