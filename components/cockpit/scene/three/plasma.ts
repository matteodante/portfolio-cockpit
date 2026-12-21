import {
  dot,
  normalView,
  positionGeometry,
  positionViewDirection,
} from 'three/tsl'
import * as THREE from 'three/webgpu'
import { gravityVertex } from '@/components/cockpit/scene/blackhole/gravity'

// A pool of emissive ellipsoids. The long axis is fixed at emission so
// orbiting the camera reveals the side of each jet and its actual length.
export function createPlasma(scene: THREE.Scene, capacity: number) {
  const shape = new THREE.IcosahedronGeometry(1, 1)
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  })
  material.vertexNode = gravityVertex
  const core = dot(normalView, positionViewDirection).saturate().pow(2.4)
  material.opacityNode = core.mul(
    positionGeometry.z.pow2().oneMinus().saturate()
  )
  const mesh = new THREE.InstancedMesh(shape, material, capacity)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.count = 0
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const intensity = new THREE.Color()
  mesh.setColorAt(0, intensity)
  mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage)
  scene.add(mesh)
  const scale = new THREE.Vector3()
  const transform = new THREE.Matrix4()
  return {
    mesh,
    draw(
      index: number,
      position: THREE.Vector3,
      rotation: THREE.Quaternion,
      radius: number,
      halfLength: number,
      color: THREE.Color,
      power: number
    ) {
      scale.set(radius, radius, halfLength)
      mesh.setMatrixAt(index, transform.compose(position, rotation, scale))
      mesh.setColorAt(index, intensity.copy(color).multiplyScalar(power))
    },
    flush(count: number) {
      mesh.visible = count > 0
      mesh.count = count
      if (count > 0) {
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    },
    dispose() {
      scene.remove(mesh)
      mesh.dispose()
      shape.dispose()
      material.dispose()
    },
  }
}
