import * as THREE from 'three'
import {
  block,
  canvasTexture,
  type Exhibit,
  part,
  seatAt,
  smooth,
  type Workshop,
} from '@/components/landing/flight/kit'

const TUBE = 420
const SIDES = 7

function memory(kind: number) {
  return canvasTexture(384, 272, (c) => {
    c.fillStyle = '#ecdfc5'
    c.fillRect(0, 0, 384, 272)
    c.strokeStyle = '#6b5a44'
    c.fillStyle = '#8c7657'
    c.lineWidth = 3
    if (kind === 0) {
      c.beginPath()
      c.arc(192, 330, 190, Math.PI, 0)
      c.fill()
      c.beginPath()
      c.arc(292, 74, 24, 0, Math.PI * 2)
      c.stroke()
    } else if (kind === 1) {
      c.beginPath()
      c.moveTo(20, 240)
      for (const [x, y] of [
        [92, 120],
        [140, 176],
        [214, 66],
        [292, 180],
        [324, 146],
        [364, 240],
      ] as const)
        c.lineTo(x, y)
      c.fill()
    } else if (kind === 2) {
      for (let r = 24; r < 120; r += 24) {
        c.beginPath()
        c.ellipse(192, 136, r * 1.4, r * 0.8, -0.3, 0, Math.PI * 2)
        c.stroke()
      }
    } else {
      for (let y = 66; y < 230; y += 34) {
        c.beginPath()
        c.moveTo(56, y)
        c.lineTo(y % 68 ? 330 : 250, y)
        c.stroke()
      }
    }
  })
}

/** Filo: one thread leaves the notebook and strings the memories together. */
export function threadExhibit({ paints }: Workshop): Exhibit {
  const root = new THREE.Group()
  const group = new THREE.Group()
  group.scale.setScalar(0.8)
  group.position.x = -0.34
  root.add(group)

  const notebook = new THREE.Group()
  notebook.position.set(-1.45, -0.15, 0.1)
  notebook.rotation.set(-0.12, 0.55, 0.16)
  group.add(notebook)
  const cloth = new THREE.MeshStandardMaterial({
    color: 0xb84a20,
    roughness: 0.8,
  })
  part(notebook, block(1.2, 1.7, 0.07, 0.03), cloth, 0, 0, 0.17)
  part(notebook, block(1.2, 1.7, 0.07, 0.03), cloth, 0, 0, -0.17)
  part(notebook, block(0.08, 1.7, 0.4, 0.035), cloth, -0.58, 0, 0)
  part(notebook, block(1.1, 1.6, 0.28, 0.02), paints.paper, 0, 0, 0)
  part(notebook, block(0.09, 1.74, 0.45, 0.02), paints.rubber, 0.36, 0, 0)
  // Its memory is encrypted, so the diary has a padlock.
  const lock = new THREE.Group()
  lock.position.set(0.36, 0, 0.3)
  notebook.add(lock)
  part(lock, block(0.32, 0.27, 0.13, 0.05), paints.brass, 0, -0.06, 0)
  part(
    lock,
    new THREE.TorusGeometry(0.1, 0.028, 10, 24, Math.PI),
    paints.titanium,
    0,
    0.07,
    0
  )
  part(
    lock,
    new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16).rotateX(Math.PI / 2),
    paints.rubber,
    0,
    -0.06,
    0.066
  )

  const spool = new THREE.Group()
  spool.position.set(1.7, -1.05, 0.5)
  spool.rotation.set(0.35, 0, 0.5)
  group.add(spool)
  for (const y of [-0.34, 0.34])
    part(
      spool,
      new THREE.CylinderGeometry(0.34, 0.34, 0.08, 40),
      paints.porcelain,
      0,
      y
    )
  const winding = Array.from(
    { length: 61 },
    (_, i) => new THREE.Vector2(i % 2 ? 0.27 : 0.25, -0.3 + i * 0.01)
  )
  part(spool, new THREE.LatheGeometry(winding, 36), paints.vermilion)

  const cards = (
    [
      [-0.35, 1.0, -0.2, 0.2],
      [0.95, 1.12, 0.1, -0.16],
      [0.35, 0.05, 0.45, 0.1],
      [1.55, 0.05, 0.2, -0.22],
    ] as const
  ).map(([x, y, z, tilt], i) => {
    const card = part(
      group,
      block(0.92, 0.65, 0.035, 0.015),
      new THREE.MeshStandardMaterial({ map: memory(i), roughness: 0.85 }),
      x,
      y,
      z
    )
    card.rotation.set(-0.1, -0.2 + i * 0.1, tilt)
    return { card, y, tilt }
  })

  const path = new THREE.CatmullRomCurve3(
    [
      [-0.95, 0.1, 0.45],
      [-0.75, 0.75, 0.3],
      [-0.35, 1.22, -0.05],
      [0.25, 1.55, 0.2],
      [0.95, 1.34, 0.25],
      [1.35, 0.85, 0.65],
      [0.75, 0.55, 0.8],
      [0.35, 0.27, 0.6],
      [0.2, -0.45, 0.75],
      [0.95, -0.35, 0.7],
      [1.55, 0.27, 0.35],
      [2.05, -0.2, 0.6],
      [1.85, -0.85, 0.75],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
  )
  const line = part(
    group,
    new THREE.TubeGeometry(path, TUBE, 0.018, SIDES),
    paints.vermilion
  )
  const seat = seatAt(group, [0, 0, 0], [0.1, 0, 0], 0.62)

  return {
    group: root,
    seat,
    pose: 'pull',
    update(story, time) {
      // The astronaut pulls the thread's loose end through every memory.
      const drawn = Math.max(0.03, smooth(story, 0.02, 0.92))
      line.geometry.setDrawRange(0, Math.floor(TUBE * drawn) * SIDES * 6)
      path.getPointAt(drawn, seat.position)
      seat.position.x += 0.3
      seat.position.y -= 0.28
      seat.position.z += 0.42
      seat.rotation.set(0.15, -0.7 + drawn * 0.5, -0.5 + Math.sin(time) * 0.06)
      for (const [i, { card, y, tilt }] of cards.entries()) {
        const caught = smooth(drawn, 0.1 + i * 0.19, 0.26 + i * 0.19)
        card.position.y = y + Math.sin(time * 0.9 + i * 1.7) * 0.035
        card.rotation.z = tilt + (1 - caught) * 0.9
        card.scale.setScalar(0.55 + caught * 0.45)
      }
      spool.rotation.y = -drawn * 9
    },
  }
}
