import { describe, expect, test } from 'bun:test'
import * as THREE from 'three/webgpu'
import { createThrusters } from '@/components/cockpit/scene/player/thrusters'

function runFlight(hz: number) {
  const scene = new THREE.Scene()
  const thrusters = createThrusters(scene, '#ff6b35')
  const input = {
    flying: true,
    speed: 20,
    position: new THREE.Vector3(),
    forward: new THREE.Vector3(0, 0, 1),
    up: new THREE.Vector3(0, 1, 0),
  }
  const original = scene.children[0] as THREE.Sprite
  for (let frame = 0; frame < hz * 2; frame++) {
    input.position.z = (frame * input.speed) / hz
    thrusters.update(1 / hz, input)
  }
  return { scene, thrusters, input, original }
}

describe('pooled jet trail', () => {
  test('continuous flight keeps one bounded GPU object and releases it safely', () => {
    const { scene, thrusters, original } = runFlight(144)
    expect(scene.children).toEqual([original])
    expect(original).toBeInstanceOf(THREE.Sprite)
    expect(original.visible).toBe(true)
    expect(original.count).toBeLessThanOrEqual(64)
    expect(thrusters.getActiveCount()).toBeGreaterThan(0)

    const material = original.material as THREE.SpriteNodeMaterial
    const posNode = material.positionNode as unknown as {
      attribute?: THREE.BufferAttribute
    }
    const scaleNode = material.scaleNode as unknown as {
      attribute?: THREE.BufferAttribute
    }
    expect(posNode.attribute?.usage).toBe(THREE.DynamicDrawUsage)
    expect(scaleNode.attribute?.usage).toBe(THREE.DynamicDrawUsage)

    const siblingSprite = new THREE.Sprite()
    const sharedGeo = siblingSprite.geometry
    let geoDisposed = false
    const onDispose = () => {
      geoDisposed = true
    }
    sharedGeo.addEventListener('dispose', onDispose)
    thrusters.dispose()
    sharedGeo.removeEventListener('dispose', onDispose)
    expect(scene.children).toHaveLength(0)
    expect(geoDisposed).toBe(false)
    siblingSprite.material.dispose()
  })

  test('emission density stays consistent across 30, 60 and 144 Hz', () => {
    const counts = [30, 60, 144].map((hz) => {
      const { thrusters } = runFlight(hz)
      const alive = thrusters.getActiveCount()
      thrusters.dispose()
      return alive
    })
    expect(Math.min(...counts)).toBeGreaterThan(30)
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(2)
  })

  test('stopping flight drains the trail and removes its draw', () => {
    const { thrusters, input, original } = runFlight(60)
    input.flying = false
    for (let frame = 0; frame < 60; frame++) thrusters.update(1 / 60, input)
    expect(original.visible).toBe(false)
    expect(thrusters.getActiveCount()).toBe(0)
    thrusters.dispose()
  })
})
