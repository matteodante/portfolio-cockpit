import { expect, test } from 'bun:test'
import * as THREE from 'three/webgpu'
import { createExplosion } from '@/components/cockpit/scene/three/explosion'

test('capture emits one bounded cloud of outward-facing 3D fragments and releases it', () => {
  const scene = new THREE.Scene()
  const explosion = createExplosion(scene)
  const { mesh } = explosion
  expect(scene.children).toEqual([mesh])
  expect(mesh).toBeInstanceOf(THREE.InstancedMesh)
  expect(mesh.visible).toBe(false)
  const origin = new THREE.Vector3(10, 0, -20)
  explosion.spawn(origin)
  expect(mesh.count).toBe(40)
  expect(mesh.visible).toBe(true)
  explosion.update(0.2)
  const center = origin.clone().setLength(origin.length() - 0.4)
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix)
    const delta = new THREE.Vector3().setFromMatrixPosition(matrix).sub(center)
    expect(delta.length()).toBeGreaterThan(0.5)
    const axis = new THREE.Vector3().setFromMatrixColumn(matrix, 2).normalize()
    expect(axis.dot(delta.normalize())).toBeCloseTo(1, 5)
  }
  for (let i = 0; i < 30; i++) explosion.update(0.05)
  expect(mesh.visible).toBe(false)
  expect(mesh.count).toBe(0)
  let disposed = false
  mesh.geometry.addEventListener('dispose', () => {
    disposed = true
  })
  explosion.dispose()
  expect(scene.children).toHaveLength(0)
  expect(disposed).toBe(true)
})
