import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js'
import { type Font, FontLoader } from 'three/addons/loaders/FontLoader.js'
import * as THREE from 'three/webgpu'
import helvetikerBold from '@/assets/fonts/helvetiker-bold.typeface.json'

type BackdropTextBundle = {
  mesh: THREE.Mesh
  light: THREE.PointLight
  environment: THREE.Texture
  update(dt: number): void
  dispose(): void
}

type Options = {
  text?: string
  position?: THREE.Vector3
  size?: number
  depth?: number
}

const font: Font = new FontLoader().parse(
  helvetikerBold as unknown as Parameters<FontLoader['parse']>[0]
)

export function createBackdropText(
  scene: THREE.Scene,
  renderer: THREE.WebGPURenderer,
  { text = 'MATTEO DANTE', position, size = 16, depth = 2 }: Options = {}
): BackdropTextBundle {
  const geo = new TextGeometry(text, {
    font,
    size,
    depth,
    curveSegments: 10,
    bevelEnabled: true,
    bevelThickness: 0.35,
    bevelSize: 0.25,
    bevelSegments: 4,
  })
  geo.computeBoundingBox()
  geo.center()

  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environmentTarget = pmrem.fromScene(room, 0.04)
  const envTexture = environmentTarget.texture
  room.dispose()
  pmrem.dispose()

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x060202,
    emissive: 0xff6b24,
    emissiveIntensity: 1.5,
    metalness: 0.55,
    roughness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.15,
    envMap: envTexture,
    envMapIntensity: 1.2,
  })
  const mesh = new THREE.Mesh(geo, mat)

  const pos = position ?? new THREE.Vector3(0, 10, -220)
  mesh.position.copy(pos)
  scene.add(mesh)

  const light = new THREE.PointLight(0xff8a3c, 260, 0, 1)
  light.position.copy(pos)
  scene.add(light)

  return {
    mesh,
    light,
    environment: envTexture,
    update(_dt) {
      const t = performance.now() * 0.00125
      const pulse = 0.5 + 0.5 * Math.sin(t)
      mat.emissiveIntensity = 1.2 + 0.6 * pulse
      light.intensity = 200 + 90 * pulse
    },
    dispose() {
      scene.remove(mesh)
      scene.remove(light)
      geo.dispose()
      mat.dispose()
      environmentTarget.dispose()
    },
  }
}
