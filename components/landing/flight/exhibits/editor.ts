import * as THREE from 'three'
import {
  block,
  canvasTexture,
  type Exhibit,
  mix,
  part,
  roundedPlane,
  screenMaterial,
  seatAt,
  smooth,
  type Workshop,
} from '@/components/landing/flight/kit'

function filmTexture() {
  const texture = canvasTexture(1024, 256, (c) => {
    c.fillStyle = '#17110d'
    c.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 4; i++) {
      const x = i * 256 + 10
      const sky = c.createLinearGradient(0, 48, 0, 208)
      sky.addColorStop(0, '#2b1420')
      sky.addColorStop(0.5, '#b8401a')
      sky.addColorStop(0.68, '#ffb25c')
      sky.addColorStop(0.7, '#3a1a12')
      sky.addColorStop(1, '#0d0a0c')
      c.fillStyle = sky
      c.fillRect(x, 46, 236, 164)
      c.fillStyle = '#ffe2a8'
      c.beginPath()
      c.arc(x + 60 + i * 36, 150 - i * 16, 15, 0, Math.PI * 2)
      c.fill()
    }
    c.globalCompositeOperation = 'destination-out'
    for (let x = 12; x < 1024; x += 32) {
      c.beginPath()
      c.roundRect(x, 12, 15, 20, 4)
      c.roundRect(x, 224, 15, 20, 4)
      c.fill()
    }
  })
  texture.wrapS = THREE.RepeatWrapping
  return texture
}

/** A strip of film that loops around the monitor. */
function ribbon() {
  const steps = 200
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const at = (a: number) =>
    new THREE.Vector3(
      Math.cos(a) * 2.25,
      Math.sin(a) * 0.62 + Math.sin(a * 2) * 0.18 - 0.1,
      Math.sin(a) * 1.35
    )
  const across = new THREE.Vector3()
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const center = at(a)
    across
      .set(0.25 * Math.sin(a), 1, -0.35 * Math.cos(a))
      .normalize()
      .multiplyScalar(0.27)
    positions.push(...center.clone().add(across).toArray())
    positions.push(...center.sub(across).toArray())
    uvs.push((i / steps) * 6, 1, (i / steps) * 6, 0)
    if (i < steps) {
      const k = i * 2
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  )
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/** Video Editor: its real timeline, and clips that click into one sequence. */
export function editorExhibit(workshop: Workshop): Exhibit {
  const { paints, texture } = workshop
  const group = new THREE.Group()
  group.rotation.y = -0.2
  group.scale.setScalar(0.88)

  part(group, block(3.3, 2.16, 0.16, 0.08), paints.graphite)
  part(
    group,
    roundedPlane(3.16, 2.007, 0.05),
    screenMaterial(texture('/blog/images/video-editor-timeline.jpg', 1920)),
    0,
    0,
    0.083
  ).castShadow = false
  part(group, block(0.5, 0.5, 0.1, 0.05), paints.titanium, 0, -1.2, -0.08)
  part(group, block(1.3, 0.09, 0.75, 0.04), paints.titanium, 0, -1.46, 0)

  const map = filmTexture()
  const strip = part(
    group,
    ribbon(),
    new THREE.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
      alphaTest: 0.5,
      roughness: 0.35,
      side: THREE.DoubleSide,
    })
  )
  strip.rotation.z = -0.16

  const clips = (
    [
      [0.92, paints.vermilion],
      [0.62, paints.porcelain],
      [0.74, paints.cobalt],
      [0.5, paints.vermilion],
    ] as const
  ).map(([width, paint]) => {
    const clip = part(group, block(width, 0.24, 0.16, 0.05), paint)
    return { clip, width }
  })
  const total = clips.reduce((sum, { width }) => sum + width + 0.03, 0)
  const playhead = part(group, block(0.035, 0.56, 0.2, 0.015), paints.glow)

  const seat = seatAt(group, [-0.95, 1.2, 0.05], [0, 0.35, 0], 0.68)
  return {
    group,
    seat,
    pose: 'sit',
    update(story, time) {
      map.offset.x = -time * 0.05 - story * 0.7
      const joined = smooth(story, 0.18, 0.75)
      let x = -total / 2
      for (const [i, { clip, width }] of clips.entries()) {
        const side = i % 2 ? 1 : -1
        clip.position.set(
          x + width / 2 + (i - 1.5) * 0.42 * (1 - joined),
          mix(-0.55 + side * 0.34, -0.8, joined),
          mix(1.3 + i * 0.12, 0.72, joined)
        )
        clip.rotation.set(
          (1 - joined) * side * 0.5,
          (1 - joined) * 0.6,
          (1 - joined) * side * 0.35
        )
        x += width + 0.03
      }
      playhead.visible = joined > 0.98
      playhead.position.set((((time * 0.35) % 1) - 0.5) * total, -0.8, 0.74)
    },
  }
}
