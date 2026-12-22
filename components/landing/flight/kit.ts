import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type Exhibit = {
  group: THREE.Group
  /** Where the astronaut's hips rest while the project is on screen. */
  seat: THREE.Object3D
  pose: PoseName
  /** Camera height above the exhibit, as a fraction of its distance. */
  elevation?: number
  /** Something the astronaut picks up on arrival and holds with both hands. */
  prop?: THREE.Object3D
  update(story: number, time: number): void
}

export type PoseName =
  'fly' | 'drift' | 'sit' | 'dive' | 'pull' | 'throw' | 'read' | 'lift' | 'wave'

export const COLORS = {
  ivory: '#f2ede3',
  orange: '#ff6b35',
  ink: '#05060a',
}

const standard = (
  color: number,
  roughness: number,
  metalness = 0,
  extra: THREE.MeshStandardMaterialParameters = {}
) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })

/** The astronaut's own paint box, so every object belongs to the same toy set. */
export function createPaints() {
  return {
    porcelain: standard(0xf0e2cb, 0.32, 0.05),
    vermilion: standard(0xff4712, 0.28, 0.1),
    cobalt: standard(0x0c5fb0, 0.28, 0.3),
    graphite: standard(0x24252b, 0.42, 0.5),
    rubber: standard(0x101014, 0.66, 0.05),
    titanium: standard(0xa39a8e, 0.3, 0.85),
    brass: standard(0xe0a04a, 0.26, 0.95),
    paper: standard(0xf3e8d2, 0.88, 0, { side: THREE.DoubleSide }),
    visor: standard(0x2a1206, 0.1, 0.9),
    glow: new THREE.MeshBasicMaterial({ color: 0xff7a3d, toneMapped: false }),
  }
}
export type Paints = ReturnType<typeof createPaints>

/** Screenshots go through the image optimizer, sized for the current screen. */
export function createTextures(
  manager: THREE.LoadingManager,
  compact: boolean
) {
  const loader = new THREE.TextureLoader(manager)
  return (path: string, width: 640 | 1080 | 1920) => {
    const size = compact && width > 640 ? 828 : width
    const texture = loader.load(
      `/_next/image?url=${encodeURIComponent(path)}&w=${size}&q=90`
    )
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    return texture
  }
}
export type Textures = ReturnType<typeof createTextures>

export type Workshop = { paints: Paints; texture: Textures }

export function part(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0
) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

export const block = (w: number, h: number, d: number, radius = 0.06) =>
  new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2, h / 2, d / 2))

export function seatAt(
  parent: THREE.Object3D,
  [x, y, z]: readonly [number, number, number],
  [rx, ry, rz]: readonly [number, number, number],
  scale = 0.72
) {
  const seat = new THREE.Object3D()
  seat.position.set(x, y, z)
  seat.rotation.set(rx, ry, rz)
  seat.scale.setScalar(scale)
  parent.add(seat)
  return seat
}

/** A flat rounded rectangle whose UVs cover the whole image. */
export function roundedPlane(width: number, height: number, radius: number) {
  const w = width / 2
  const h = height / 2
  const shape = new THREE.Shape()
    .moveTo(-w + radius, -h)
    .lineTo(w - radius, -h)
    .quadraticCurveTo(w, -h, w, -h + radius)
    .lineTo(w, h - radius)
    .quadraticCurveTo(w, h, w - radius, h)
    .lineTo(-w + radius, h)
    .quadraticCurveTo(-w, h, -w, h - radius)
    .lineTo(-w, -h + radius)
    .quadraticCurveTo(-w, -h, -w + radius, -h)
  const geometry = new THREE.ShapeGeometry(shape, 8)
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5)
  return geometry
}

export const screenMaterial = (map: THREE.Texture) =>
  new THREE.MeshBasicMaterial({ map, toneMapped: false })

/** An iPhone showing a real capture of the app. */
export function phone({ paints }: Workshop, map: THREE.Texture, height = 2.3) {
  const group = new THREE.Group()
  const width = height * 0.475
  part(group, block(width, height, 0.13, 0.065), paints.titanium)
  part(
    group,
    roundedPlane(width * 0.965, height * 0.983, width * 0.13),
    paints.rubber,
    0,
    0,
    0.0665
  )
  part(
    group,
    roundedPlane(width * 0.92, height * 0.96, width * 0.11),
    screenMaterial(map),
    0,
    0,
    0.069
  ).castShadow = false
  return group
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (context) draw(context)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Bend a plane around its vertical axis, like a sheet caught mid-air. */
export function sheet(width: number, height: number, bend: number) {
  const geometry = new THREE.PlaneGeometry(width, height, 14, 1)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / width
    position.setZ(i, bend * (4 * x * x + 0.5 * Math.sin(x * 5)))
  }
  geometry.computeVertexNormals()
  return geometry
}

export const smooth = THREE.MathUtils.smoothstep
export const mix = THREE.MathUtils.lerp
