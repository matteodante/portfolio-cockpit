import { expect, test } from 'bun:test'
import * as THREE from 'three/webgpu'
import { createAsteroids } from '@/components/cockpit/scene/three/asteroids'

test('each rock retains its draw index and collision position through its orbit', () => {
  const scene = new THREE.Scene()
  const volume = new THREE.Data3DTexture()
  const rocks = createAsteroids(scene, {
    volume,
    count: 16,
    innerRadius: 12,
    outerRadius: 95,
  })
  try {
    const eye = new THREE.Vector3(0, 4, -114)
    rocks.update(1)
    expect(rocks.mesh.count).toBe(16)
    const original = Array.from({ length: 16 }, (_, i) =>
      rocks.getPosition(i, new THREE.Vector3())
    )
    const closest = new THREE.Vector3()
    expect(rocks.checkCollision(eye, 1.6, closest)).toBe(-1)
    expect(closest.distanceTo(eye)).toBeCloseTo(
      Math.min(...original.map((position) => position.distanceTo(eye)))
    )
    for (let i = 0; i < 120; i++) rocks.update(1 / 30)
    const matrix = new THREE.Matrix4()
    const position = new THREE.Vector3()
    for (let i = 0; i < rocks.mesh.count; i++) {
      rocks.mesh.getMatrixAt(i, matrix)
      position.setFromMatrixPosition(matrix)
      const id = rocks.checkCollision(position, 0, closest)
      expect(id).toBe(i)
      expect(closest.distanceTo(original[id]!)).toBeGreaterThan(1)
      expect(closest.equals(rocks.getPosition(id, new THREE.Vector3()))).toBe(
        true
      )
      expect(position.distanceTo(closest)).toBeLessThan(0.00001)
    }
  } finally {
    rocks.dispose()
    volume.dispose()
  }
  expect(scene.children.length).toBe(0)
})
