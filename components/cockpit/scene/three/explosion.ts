import {
  instancedDynamicBufferAttribute,
  length,
  smoothstep,
  uv,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

const PARTICLE_COUNT = 40
const PARTICLE_SIZE = 1.8
const LIFE = 1.1
const BURST_SPEED = 18

type Particle = {
  alive: boolean
  life: number
  vel: THREE.Vector3
}

export type ExplosionBundle = {
  sprite: THREE.Sprite
  spawn(pos: THREE.Vector3): void
  update(dt: number): void
  dispose(): void
}

export function createExplosion(scene: THREE.Scene): ExplosionBundle {
  const positions = new Float32Array(PARTICLE_COUNT * 3)
  const colors = new Float32Array(PARTICLE_COUNT * 3)
  const sizes = new Float32Array(PARTICLE_COUNT)

  const positionAttribute = new THREE.InstancedBufferAttribute(
    positions,
    3
  ).setUsage(THREE.DynamicDrawUsage)
  const colorAttribute = new THREE.InstancedBufferAttribute(colors, 3).setUsage(
    THREE.DynamicDrawUsage
  )
  const sizeAttribute = new THREE.InstancedBufferAttribute(sizes, 1).setUsage(
    THREE.DynamicDrawUsage
  )

  const material = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  material.positionNode = instancedDynamicBufferAttribute<'vec3'>(
    positionAttribute,
    'vec3'
  )
  material.colorNode = instancedDynamicBufferAttribute<'vec3'>(
    colorAttribute,
    'vec3'
  )
  material.scaleNode = instancedDynamicBufferAttribute<'float'>(
    sizeAttribute,
    'float'
  )
  material.opacityNode = smoothstep(
    0.1,
    1,
    length(uv().sub(0.5)).mul(2)
  ).oneMinus()

  const sprite = new THREE.Sprite(material)
  sprite.count = PARTICLE_COUNT
  sprite.frustumCulled = false
  sprite.visible = false
  scene.add(sprite)

  const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, () => ({
    alive: false,
    life: 0,
    vel: new THREE.Vector3(),
  }))

  return {
    sprite,
    spawn(pos) {
      sprite.visible = true
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i] as Particle
        p.alive = true
        p.life = LIFE
        const theta = Math.random() * Math.PI * 2
        const cosPhi = 2 * Math.random() - 1
        const sinPhi = Math.sqrt(1 - cosPhi * cosPhi)
        const speed = BURST_SPEED * (0.5 + Math.random() * 0.9)
        p.vel.set(
          sinPhi * Math.cos(theta) * speed,
          sinPhi * Math.sin(theta) * speed,
          cosPhi * speed
        )
        const ix = i * 3
        positions[ix] = pos.x
        positions[ix + 1] = pos.y
        positions[ix + 2] = pos.z
        colors[ix] = 1
        colors[ix + 1] = 0.75
        colors[ix + 2] = 0.35
        sizes[i] = PARTICLE_SIZE
      }
      positionAttribute.needsUpdate = true
      colorAttribute.needsUpdate = true
      sizeAttribute.needsUpdate = true
    },
    update(dt) {
      let anyAlive = false
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i] as Particle
        if (!p.alive) continue
        anyAlive = true
        p.life -= dt
        const ix = i * 3
        if (p.life <= 0) {
          p.alive = false
          colors[ix] = 0
          colors[ix + 1] = 0
          colors[ix + 2] = 0
          sizes[i] = 0
          continue
        }
        positions[ix] = (positions[ix] as number) + p.vel.x * dt
        positions[ix + 1] = (positions[ix + 1] as number) + p.vel.y * dt
        positions[ix + 2] = (positions[ix + 2] as number) + p.vel.z * dt
        p.vel.multiplyScalar(0.92 ** (dt * 60))
        const k = p.life / LIFE
        const fade = k * k
        colors[ix] = fade
        colors[ix + 1] = 0.75 * fade
        colors[ix + 2] = 0.35 * fade
        sizes[i] = PARTICLE_SIZE
      }
      if (anyAlive) {
        positionAttribute.needsUpdate = true
        colorAttribute.needsUpdate = true
        sizeAttribute.needsUpdate = true
      }
      sprite.visible = anyAlive
    },
    dispose() {
      scene.remove(sprite)
      positionAttribute.dispose()
      colorAttribute.dispose()
      sizeAttribute.dispose()
      material.dispose()
    },
  }
}
