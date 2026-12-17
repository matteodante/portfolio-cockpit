import { describe, expect, test } from 'bun:test'
import * as THREE from 'three/webgpu'
import { createExplosion } from '@/components/cockpit/scene/three/explosion'

describe('explosion particle burst', () => {
  test('stays hidden until spawn, fades out over lifetime, and preserves shared Sprite geometry on dispose', () => {
    const scene = new THREE.Scene()
    const explosion = createExplosion(scene)

    expect(scene.children).toEqual([explosion.sprite])
    expect(explosion.sprite).toBeInstanceOf(THREE.Sprite)
    expect(explosion.sprite.visible).toBe(false)
    expect(explosion.sprite.count).toBe(40)

    const material = explosion.sprite.material as THREE.SpriteNodeMaterial
    const posNode = material.positionNode as unknown as {
      attribute?: THREE.BufferAttribute
    }
    const colorNode = material.colorNode as unknown as {
      attribute?: THREE.BufferAttribute
    }
    const scaleNode = material.scaleNode as unknown as {
      attribute?: THREE.BufferAttribute
    }
    expect(posNode.attribute?.usage).toBe(THREE.DynamicDrawUsage)
    expect(colorNode.attribute?.usage).toBe(THREE.DynamicDrawUsage)
    expect(scaleNode.attribute?.usage).toBe(THREE.DynamicDrawUsage)

    explosion.spawn(new THREE.Vector3(10, 0, -20))
    expect(explosion.sprite.visible).toBe(true)

    explosion.update(0.2)
    expect(explosion.sprite.visible).toBe(true)

    for (let i = 0; i < 30; i++) explosion.update(0.05)
    expect(explosion.sprite.visible).toBe(false)

    const sibling = new THREE.Sprite()
    const sharedGeo = sibling.geometry
    let geoDisposed = false
    const onDispose = () => {
      geoDisposed = true
    }
    sharedGeo.addEventListener('dispose', onDispose)
    explosion.dispose()
    sharedGeo.removeEventListener('dispose', onDispose)
    expect(scene.children).toHaveLength(0)
    expect(geoDisposed).toBe(false)
    sibling.material.dispose()
  })
})
