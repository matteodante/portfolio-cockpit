import * as THREE from 'three'
import {
  block,
  type Exhibit,
  mix,
  part,
  roundedPlane,
  seatAt,
  smooth,
  type Workshop,
} from '@/components/landing/flight/kit'

/** The three-colour triangle that every graphics programmer draws first. */
function rainbow(size: number, depth: number) {
  const corners = [
    [0, 1, 0],
    [-0.95, -0.72, 0.55],
    [0.95, -0.72, 0.55],
    [0, -0.72, -1.1],
  ]
  const tints = [
    [1, 0.05, 0.08],
    [0.03, 0.95, 0.18],
    [0.05, 0.18, 1],
    [1, 0.75, 0.05],
  ]
  const positions: number[] = []
  const colors: number[] = []
  for (const face of [
    [0, 1, 2],
    [0, 2, 3],
    [0, 3, 1],
    [1, 3, 2],
  ]) {
    for (const index of face) {
      const [x = 0, y = 0, z = 0] = corners[index] ?? []
      positions.push(x * size, y * size, z * size * depth)
      colors.push(...(tints[index] ?? []))
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  )
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** Portico: a 2003 monitor on one side, a browser tab on the other. */
export function portalExhibit({ paints }: Workshop): Exhibit {
  const group = new THREE.Group()
  group.scale.setScalar(0.86)

  const monitor = new THREE.Group()
  monitor.position.set(-1.25, -0.1, 0)
  monitor.rotation.y = 0.5
  group.add(monitor)
  const beige = new THREE.MeshStandardMaterial({
    color: 0xcdb792,
    roughness: 0.5,
  })
  part(monitor, block(1.75, 1.6, 0.5, 0.12), beige)
  const tube = block(1.55, 1.4, 1.15, 0.12)
  const position = tube.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const taper = mix(0.62, 1, position.getZ(i) / 1.15 + 0.5)
    position.setX(i, position.getX(i) * taper)
    position.setY(i, position.getY(i) * taper)
  }
  tube.computeVertexNormals()
  part(monitor, tube, beige, 0, 0, -0.7)
  part(monitor, block(1.42, 1.14, 0.08, 0.1), paints.rubber, 0, 0.1, 0.235)
  const glass = part(
    monitor,
    roundedPlane(1.28, 1, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0x0a1230,
      roughness: 0.12,
      metalness: 0.2,
      emissive: 0x0b1a4a,
      emissiveIntensity: 0.45,
    }),
    0,
    0.1,
    0.28
  )
  glass.castShadow = false
  part(monitor, block(0.1, 0.05, 0.04, 0.02), paints.glow, 0.62, -0.66, 0.26)
  for (const x of [-0.6, -0.42, -0.24])
    part(
      monitor,
      block(0.11, 0.06, 0.04, 0.02),
      paints.graphite,
      x,
      -0.66,
      0.25
    )
  part(
    monitor,
    new THREE.CylinderGeometry(0.42, 0.6, 0.16, 32),
    beige,
    0,
    -0.9,
    -0.35
  )

  const tab = new THREE.Group()
  tab.position.set(1.3, 0.12, 0.1)
  tab.rotation.y = -0.42
  group.add(tab)
  const pane = new THREE.MeshPhysicalMaterial({
    color: 0x9fc4ff,
    roughness: 0.08,
    transparent: true,
    opacity: 0.13,
    clearcoat: 1,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  part(tab, roundedPlane(1.95, 1.75, 0.1), pane).castShadow = false
  // A real frame, not an outline: four rounded bars and the title bar.
  part(tab, block(2.03, 0.27, 0.12, 0.06), paints.porcelain, 0, 0.92, 0)
  part(tab, block(2.03, 0.07, 0.12, 0.03), paints.porcelain, 0, -0.9, 0)
  for (const x of [-0.98, 0.98])
    part(tab, block(0.07, 1.86, 0.12, 0.03), paints.porcelain, x, 0, 0)
  for (const [i, paint] of [
    paints.vermilion,
    paints.brass,
    paints.cobalt,
  ].entries())
    part(
      tab,
      new THREE.SphereGeometry(0.05, 16, 12),
      paint,
      -0.84 + i * 0.15,
      0.92,
      0.06
    )

  const shape = rainbow(0.42, 1)
  const paint = new THREE.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
  })
  const traveller = part(group, shape, paint)
  const from = new THREE.Vector3(-0.95, 0, 0.55)
  const to = new THREE.Vector3(1.28, 0.05, 0.2)

  // The geometry crossing over: every strand joins the same two corners.
  const strands: number[] = []
  const tints: number[] = []
  const palette = [0xff2030, 0x18e84a, 0x2a50ff].map((c) => new THREE.Color(c))
  const point = new THREE.Vector3()
  for (let s = 0; s < 36; s++) {
    const color = palette[s % 3] ?? new THREE.Color()
    const spin = (s / 36) * Math.PI * 2
    for (let i = 0; i < 28; i++) {
      for (const t of [i / 28, (i + 1) / 28]) {
        const waist = 0.42 - 0.3 * Math.sin(Math.PI * t)
        point.lerpVectors(from, to, t)
        strands.push(
          point.x,
          point.y +
            Math.sin(spin + t * 2.4) * waist +
            Math.sin(3.14 * t) * 0.18,
          point.z + Math.cos(spin + t * 2.4) * waist
        )
        tints.push(color.r, color.g, color.b)
      }
    }
  }
  const web = new THREE.BufferGeometry()
  web.setAttribute('position', new THREE.Float32BufferAttribute(strands, 3))
  web.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3))
  const thread = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  group.add(new THREE.LineSegments(web, thread))

  // Halfway out of the tab, like the triangle.
  const seat = seatAt(group, [1.35, 0.95, 0.75], [0.35, -0.35, 0.75], 0.74)
  return {
    group,
    seat,
    pose: 'dive',
    update(story, time) {
      const crossing = smooth(story, 0.2, 0.85)
      traveller.position.lerpVectors(from, to, crossing)
      traveller.position.y += Math.sin(Math.PI * crossing) * 0.18
      traveller.rotation.set(0, time * 0.8, 0)
      const squeeze = 1 - 0.55 * Math.sin(Math.PI * crossing)
      traveller.scale.setScalar(mix(0.95, 1.25, crossing) * squeeze)
      thread.opacity = 0.14 + 0.5 * Math.sin(Math.PI * crossing)
      seat.position.z = 0.75 + 0.12 * Math.sin(time * 1.2)
    },
  }
}
