import * as THREE from 'three/webgpu'
import { createPlasma } from '@/components/cockpit/scene/three/plasma'

const PARTICLE_COUNT = 40
const LIFE = 1.1
const BURST_SPEED = 18
const Z = new THREE.Vector3(0, 0, 1)

export function createExplosion(scene: THREE.Scene) {
  const burst = createPlasma(scene, PARTICLE_COUNT)
  burst.mesh.renderOrder = 20
  const origin = new THREE.Vector3()
  const inward = new THREE.Vector3()
  const point = new THREE.Vector3()
  const cold = new THREE.Color(1, 0.074, 0.008)
  const hot = new THREE.Color(1, 0.78, 0.35)
  const color = new THREE.Color()
  const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
    rotation: new THREE.Quaternion(),
    velocity: new THREE.Vector3(),
  }))
  let age = LIFE
  function update(dt: number) {
    if (age >= LIFE) return
    age += dt
    if (age >= LIFE) return burst.flush(0)
    const k = 1 - age / LIFE
    const drag = -60 * Math.log(0.92)
    const travel = -Math.expm1(-drag * age) / drag
    color.lerpColors(cold, hot, k * k)
    for (const [i, p] of particles.entries()) {
      point.copy(origin).addScaledVector(p.velocity, travel)
      point.addScaledVector(inward, age * age * 10)
      const span = 0.065 + p.velocity.length() * 0.042 * Math.exp(-drag * age)
      const radius = 0.025 + 0.021 * Math.abs(Math.sin(i * 42))
      burst.draw(i, point, p.rotation, radius * k, span, color, 4.7 * k * k)
    }
    burst.flush(particles.length)
  }
  return {
    mesh: burst.mesh,
    spawn(pos: THREE.Vector3) {
      origin.copy(pos)
      inward.copy(pos).normalize().negate()
      age = 0
      for (const p of particles) {
        p.velocity.randomDirection()
        p.rotation.setFromUnitVectors(Z, p.velocity)
        p.velocity.multiplyScalar(BURST_SPEED * (0.5 + Math.random() * 0.9))
      }
      update(0)
    },
    update,
    dispose: burst.dispose,
  }
}
