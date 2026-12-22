import * as THREE from 'three'
import {
  block,
  canvasTexture,
  type Exhibit,
  mix,
  part,
  phone,
  seatAt,
  smooth,
  type Workshop,
} from '@/components/landing/flight/kit'

const PAGE = 1.5
const DEPTH = 1.95

function lesson(kind: number) {
  return canvasTexture(384, 500, (c) => {
    c.fillStyle = '#f3e8d2'
    c.fillRect(0, 0, 384, 500)
    c.strokeStyle = '#7a684f'
    c.lineWidth = 3
    const cx = 192
    const cy = 200
    c.beginPath()
    if (kind % 3 === 0) {
      c.arc(cx, cy, 104, 0, Math.PI * 2)
      c.moveTo(cx - 104, cy)
      c.lineTo(cx + 104, cy)
      c.lineTo(cx, cy - 104)
      c.closePath()
    } else if (kind % 3 === 1) {
      c.moveTo(cx, cy - 110)
      c.lineTo(cx + 116, cy + 90)
      c.lineTo(cx - 116, cy + 90)
      c.closePath()
      c.moveTo(cx, cy - 110)
      c.lineTo(cx, cy + 90)
    } else {
      // The rule of thirds, the lesson open on the phone.
      c.rect(cx - 120, cy - 84, 240, 168)
      for (const k of [-1, 1]) {
        c.moveTo(cx + k * 40, cy - 84)
        c.lineTo(cx + k * 40, cy + 84)
        c.moveTo(cx - 120, cy + k * 28)
        c.lineTo(cx + 120, cy + k * 28)
      }
    }
    c.stroke()
    c.lineWidth = 5
    c.strokeStyle = '#b8a688'
    for (let y = 356; y < 460; y += 30) {
      c.beginPath()
      c.moveTo(56, y)
      c.lineTo(y === 446 ? 220 : 328, y)
      c.stroke()
    }
  })
}

const rise = (x: number) =>
  0.3 * Math.sin(Math.min(1, x * 1.25) * 2.2) * (1 - x * 0.55)

/** Half of the open book, as a solid block of paper. */
function pages() {
  const outline = new THREE.Shape().moveTo(0, 0)
  for (let i = 0; i <= 24; i++)
    outline.lineTo((i / 24) * PAGE, rise(i / 24) + 0.1)
  outline.lineTo(PAGE, 0)
  return new THREE.ExtrudeGeometry(outline, {
    depth: DEPTH,
    bevelEnabled: false,
  }).translate(0, 0, -DEPTH / 2)
}

function printed(lift: number) {
  const geometry = new THREE.PlaneGeometry(PAGE, DEPTH, 24, 1)
    .rotateX(-Math.PI / 2)
    .translate(PAGE / 2, 0, 0)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++)
    position.setY(i, rise(position.getX(i) / PAGE) + lift)
  geometry.computeVertexNormals()
  return geometry
}

/** Maestro: the lesson climbs out of the book and into the app. */
export function bookExhibit(workshop: Workshop): Exhibit {
  const { paints, texture } = workshop
  const group = new THREE.Group()
  const book = new THREE.Group()
  book.position.set(-0.15, -1.2, 0.1)
  book.rotation.set(0.42, -0.24, 0)
  group.add(book)
  const prints = [0, 1, 2].map(
    (kind) =>
      new THREE.MeshStandardMaterial({
        map: lesson(kind),
        roughness: 0.85,
        side: THREE.DoubleSide,
      })
  )
  const [left, right, turning] = prints
  if (!(left && right && turning)) throw new Error('Missing lesson pages')
  const solid = pages()
  const print = printed(0.106)
  for (const side of [-1, 1]) {
    const half = new THREE.Group()
    // A half turn, not a mirror: normals and lessons keep facing up.
    half.rotation.y = side < 0 ? Math.PI : 0
    book.add(half)
    part(half, solid, paints.paper)
    const face = part(half, print, side < 0 ? left : right)
    face.castShadow = false
    part(
      half,
      block(PAGE + 0.1, 0.07, DEPTH + 0.16, 0.03),
      paints.cobalt,
      PAGE / 2,
      -0.04,
      0
    )
  }
  const ribbon = part(
    book,
    block(0.09, 0.012, 0.5, 0.005),
    paints.vermilion,
    0.06,
    0.11,
    DEPTH / 2 + 0.2
  )
  ribbon.rotation.x = 0.3
  const page = new THREE.Group()
  page.position.y = 0.02
  book.add(page)
  part(page, printed(0.1), turning)

  const device = phone(
    workshop,
    texture('/blog/images/maestro-lesson.jpg', 1080)
  )
  group.add(device)

  const cards = [0, 1, 2, 3].map((i) => {
    const card = part(
      group,
      block(0.44, 0.56, 0.03, 0.012),
      prints[i % 3] ?? left
    )
    return card
  })
  const climb = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.9, -0.7, 0.5),
    new THREE.Vector3(-1.5, 0.7, 0.4),
    new THREE.Vector3(0.45, 0.75, 0.3)
  )
  const seat = seatAt(group, [-1.35, -0.42, 0.45], [0.05, 0.75, 0], 0.72)

  return {
    group,
    seat,
    pose: 'read',
    elevation: 0.2,
    update(story, time) {
      const out = smooth(story, 0, 0.55)
      device.position.set(
        0.95,
        mix(-1.4, 0.32, out) + Math.sin(time) * 0.03,
        mix(0, -0.1, out)
      )
      device.scale.setScalar(mix(0.35, 1, out))
      device.rotation.set(-0.06, mix(-1.6, -0.3, out), 0.05)
      for (const [i, card] of cards.entries()) {
        const t = (story * 0.9 + i * 0.25 + time * 0.03) % 1
        climb.getPoint(t, card.position)
        card.rotation.set(-0.2, 0.5 - t * 0.7, 0.35 - t * 0.6)
        card.scale.setScalar(Math.sin(Math.PI * t))
      }
      const turn = Math.PI * smooth((time * 0.16 + story) % 1, 0.25, 0.75)
      page.rotation.z = turn
      page.scale.y = Math.cos(turn) || 0.001
    },
  }
}
