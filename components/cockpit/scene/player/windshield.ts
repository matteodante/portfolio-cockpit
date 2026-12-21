import * as THREE from 'three/webgpu'
import { WINDSHIELD_TIME } from '@/components/cockpit/scene/player/player-constants'
import type { PlayerState } from '@/components/cockpit/scene/player/player-physics'

// The glass, film and center brace are separate parts of the Blender canopy.
// A single instanced draw carries fragments in ship space while the pilot
// moves away. The model stays broken until it is boarded again.
export function createWindshield(ship: THREE.Group) {
  const glass: THREE.Object3D[] = []
  ship.traverse((node) => {
    if (
      node.name === 'WindshieldBrace' ||
      (node instanceof THREE.Mesh &&
        /Solar screen|Gold film/.test(node.material.name))
    )
      glass.push(node)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-0.61, -0.43, 0, 0.8, -0.27, 0, 0.16, 0.72, 0],
      3
    )
  )
  const material = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  const shards = new THREE.InstancedMesh(geometry, material, 42)
  shards.renderOrder = 20
  shards.frustumCulled = false
  shards.visible = false
  const transform = new THREE.Object3D()
  const color = new THREE.Color()
  ship.add(shards)
  for (let i = 0; i < shards.count; i++) {
    shards.setColorAt(
      i,
      color
        .setHex(i % 4 === 0 ? 0xffac42 : 0xb5ebff)
        .multiplyScalar(0.7 + (i % 5) * 0.27)
    )
  }
  return {
    update(player: PlayerState, reduced: boolean) {
      const elapsed = player.stunElapsed - WINDSHIELD_TIME
      const broken = player.shattered && (!player.ejected || elapsed >= 0)
      for (const pane of glass) pane.visible = !broken
      shards.visible = broken && player.ejected && elapsed < 1.28 && !reduced
      if (!shards.visible) return
      material.opacity = 1 - THREE.MathUtils.smoothstep(elapsed, 0.4, 1.28)
      for (let i = 0; i < shards.count; i++) {
        const a = i * 2.39996 + Math.sin(i * 7.72) * 0.24
        const speed = 1.4 + ((i * 17) % 11) * 0.9
        const spread =
          0.32 + Math.sqrt(i / shards.count) * 0.63 + speed * elapsed
        transform.position.set(
          Math.sin(a) * spread,
          1.99 + Math.cos(a) * spread * 0.68 + elapsed * 1.65,
          2.77 + elapsed * (3 + ((i * 11) % 16))
        )
        transform.rotation.set(
          a + elapsed * speed,
          i + elapsed * 11,
          a - elapsed * 6
        )
        const size = 0.045 + ((i * 19) % 13) * 0.015
        transform.scale.set(size, size * 1.72, size)
        transform.updateMatrix()
        shards.setMatrixAt(i, transform.matrix)
      }
      shards.instanceMatrix.needsUpdate = true
    },
    dispose() {
      shards.dispose()
    },
  }
}
