import {
  instancedDynamicBufferAttribute,
  length,
  mix,
  smoothstep,
  uniform,
  uv,
  vec3,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

const MAX_PARTICLES = 64
const PARTICLE_LIFE = 0.6
const PAIRS_PER_SECOND = 30
const PARTICLE_BASE_SIZE = 0.42
const SIDES = [-1, 1] as const

type ThrusterInput = {
  flying: boolean
  speed: number
  position: THREE.Vector3
  forward: THREE.Vector3
  up: THREE.Vector3
}

/** Instanced billboard sprite pool (WebGPU locks point primitives to 1px). */
export function createThrusters(scene: THREE.Scene, accentHex: string) {
  const positions = new Float32Array(MAX_PARTICLES * 3)
  const sizes = new Float32Array(MAX_PARTICLES)
  const lives = new Float32Array(MAX_PARTICLES)

  const positionAttribute = new THREE.InstancedBufferAttribute(
    positions,
    3
  ).setUsage(THREE.DynamicDrawUsage)
  const sizeAttribute = new THREE.InstancedBufferAttribute(sizes, 1).setUsage(
    THREE.DynamicDrawUsage
  )

  const color = new THREE.Color(accentHex)
  const accentUniform = uniform(color)
  const sizeNode = instancedDynamicBufferAttribute<'float'>(
    sizeAttribute,
    'float'
  )
  const lifeNode = sizeNode.div(PARTICLE_BASE_SIZE)
  const radius = length(uv().sub(0.5)).mul(2)
  const glow = smoothstep(0.05, 1, radius).oneMinus()
  const core = smoothstep(0, 0.4, radius).oneMinus()

  const material = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  material.positionNode = instancedDynamicBufferAttribute<'vec3'>(
    positionAttribute,
    'vec3'
  )
  material.scaleNode = sizeNode
  material.colorNode = mix(accentUniform, vec3(1, 0.88, 0.62), core)
  material.opacityNode = glow.mul(glow).mul(lifeNode).mul(0.8)

  const sprite = new THREE.Sprite(material)
  sprite.count = MAX_PARTICLES
  sprite.frustumCulled = false
  sprite.visible = false
  scene.add(sprite)

  const previous = new THREE.Vector3()
  const source = new THREE.Vector3()
  const right = new THREE.Vector3()
  let cursor = 0
  let emission = 0
  let emitting = false

  return {
    update(dt: number, input: ThrusterInput) {
      let alive = false
      for (let i = 0; i < MAX_PARTICLES; i++) {
        lives[i] = Math.max(0, (lives[i] ?? 0) - dt)
        sizes[i] = PARTICLE_BASE_SIZE * ((lives[i] ?? 0) / PARTICLE_LIFE) ** 1.4
        if ((lives[i] ?? 0) > 0) alive = true
      }
      const active = input.flying && input.speed > 1
      if (!emitting) previous.copy(input.position)
      if (active) {
        emission += dt * PAIRS_PER_SECOND
        const pairs = Math.floor(emission)
        emission -= pairs
        right.crossVectors(input.forward, input.up).normalize()
        for (let pair = 0; pair < pairs; pair++) {
          source
            .lerpVectors(previous, input.position, (pair + 1) / pairs)
            .addScaledVector(input.forward, -0.55)
            .addScaledVector(input.up, 0.6)
          for (const side of SIDES) {
            const offset = cursor * 3
            positions[offset] = source.x + right.x * side * 0.25
            positions[offset + 1] = source.y + right.y * side * 0.25
            positions[offset + 2] = source.z + right.z * side * 0.25
            lives[cursor] = PARTICLE_LIFE
            sizes[cursor] = PARTICLE_BASE_SIZE
            cursor = (cursor + 1) % MAX_PARTICLES
            alive = true
          }
        }
      } else {
        emission = 0
      }
      previous.copy(input.position)
      emitting = active
      sprite.visible = alive
      if (alive) {
        positionAttribute.needsUpdate = true
        sizeAttribute.needsUpdate = true
      }
    },
    getActiveCount(): number {
      let count = 0
      for (let i = 0; i < MAX_PARTICLES; i++) {
        if ((sizes[i] ?? 0) > 0.001) count += 1
      }
      return count
    },
    setAccent(value: THREE.Color) {
      color.copy(value)
    },
    dispose() {
      scene.remove(sprite)
      positionAttribute.dispose()
      sizeAttribute.dispose()
      material.dispose()
    },
  }
}
