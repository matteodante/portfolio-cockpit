import * as THREE from 'three/webgpu'
import { createPlasma } from '@/components/cockpit/scene/three/plasma'

const MAX_PARTICLES = 64
const PARTICLE_LIFE = 0.6
const PAIRS_PER_SECOND = 30
const SIDES = [-1, 1] as const
const Z = new THREE.Vector3(0, 0, 1)

type ThrusterInput = {
  flying: boolean
  speed: number
  position: THREE.Vector3
  forward: THREE.Vector3
  up: THREE.Vector3
}

export function createThrusters(scene: THREE.Scene, accentHex: string) {
  const trail = createPlasma(scene, MAX_PARTICLES)
  trail.mesh.renderOrder = 20
  const particles = Array.from({ length: MAX_PARTICLES }, () => ({
    position: new THREE.Vector3(),
    rotation: new THREE.Quaternion(),
    life: 0,
    span: 0,
  }))
  const color = new THREE.Color(accentHex)
  const previous = new THREE.Vector3()
  const source = new THREE.Vector3()
  const right = new THREE.Vector3()
  let cursor = 0
  let emission = 0
  let emitting = false

  return {
    update(dt: number, input: ThrusterInput) {
      const active = input.flying && input.speed > 1
      if (!emitting) previous.copy(input.position)
      for (const particle of particles)
        particle.life = Math.max(0, particle.life - dt)
      if (active) {
        emission += dt * PAIRS_PER_SECOND
        const pairs = Math.floor(emission)
        emission -= pairs
        right.crossVectors(input.forward, input.up).normalize()
        for (let pair = 0; pair < pairs; pair++) {
          const age = (pairs - 1 - pair + emission) / PAIRS_PER_SECOND
          const span = (0.56 * input.speed) / PAIRS_PER_SECOND
          source
            .lerpVectors(previous, input.position, 1 - age / dt)
            .addScaledVector(input.forward, -0.55 - span)
            .addScaledVector(input.up, 0.45)
          for (const side of SIDES) {
            const particle = particles[cursor]!
            particle.position.copy(source).addScaledVector(right, side * 0.115)
            particle.rotation.setFromUnitVectors(Z, input.forward)
            particle.span = span
            particle.life = PARTICLE_LIFE - age
            cursor = (cursor + 1) % MAX_PARTICLES
          }
        }
      } else emission = 0
      previous.copy(input.position)
      emitting = active
      let count = 0
      for (const p of particles) {
        if (p.life <= 0.0001) continue
        const k = p.life / PARTICLE_LIFE
        trail.draw(
          count++,
          p.position,
          p.rotation,
          0.047 * k,
          p.span * (0.48 + k),
          color,
          0.93 * k ** 4
        )
      }
      trail.flush(count)
    },
    getActiveCount: () => trail.mesh.count,
    setAccent(value: THREE.Color) {
      color.copy(value)
    },
    dispose: trail.dispose,
  }
}
