import * as THREE from 'three'
import {
  block,
  canvasTexture,
  type Exhibit,
  part,
  seatAt,
  sheet,
  smooth,
  type Workshop,
} from '@/components/landing/flight/kit'

function formTexture() {
  return canvasTexture(320, 420, (c) => {
    c.fillStyle = '#f4ebd8'
    c.fillRect(0, 0, 320, 420)
    c.fillStyle = '#ff6b35'
    c.fillRect(36, 40, 120, 16)
    c.strokeStyle = '#8b7a62'
    c.lineWidth = 4
    for (let i = 0; i < 4; i++) {
      c.strokeRect(38, 96 + i * 58, 22, 22)
      c.beginPath()
      c.moveTo(80, 108 + i * 58)
      c.lineTo(i % 2 ? 230 : 282, 108 + i * 58)
      c.stroke()
    }
    c.fillStyle = '#24252b'
    c.fillRect(196, 346, 86, 34)
  })
}

/** Miniform: every message lands in the tray, whatever happens to the email. */
export function inboxExhibit({ paints }: Workshop): Exhibit {
  const group = new THREE.Group()
  const tray = new THREE.Group()
  tray.position.set(-0.1, -0.95, 0)
  tray.rotation.set(0.28, -0.42, 0)
  group.add(tray)
  part(tray, block(2.5, 0.1, 1.9, 0.04), paints.graphite, 0, 0, 0)
  for (const x of [-1.22, 1.22])
    part(tray, block(0.1, 0.72, 1.9, 0.045), paints.graphite, x, 0.33, 0)
  part(tray, block(2.5, 0.72, 0.1, 0.045), paints.graphite, 0, 0.33, -0.92)
  for (const x of [-0.92, 0.92])
    part(tray, block(0.68, 0.72, 0.1, 0.045), paints.graphite, x, 0.33, 0.92)
  part(tray, block(1.3, 0.26, 0.1, 0.045), paints.graphite, 0, 0.1, 0.92)
  part(tray, block(0.34, 0.07, 0.04, 0.02), paints.glow, 0.94, 0.36, 0.975)
  part(tray, block(0.5, 0.2, 0.03, 0.02), paints.vermilion, -0.94, 0.36, 0.97)

  const paper = new THREE.MeshStandardMaterial({
    map: formTexture(),
    roughness: 0.85,
    side: THREE.DoubleSide,
  })
  const flat = new THREE.BoxGeometry(1.15, 0.018, 1.5)
  for (let i = 0; i < 7; i++)
    part(tray, flat, paints.paper, 0, 0.08 + i * 0.028, 0).rotation.y =
      Math.sin(i * 7) * 0.08

  const letters = Array.from({ length: 6 }, (_, i) => {
    const mesh = part(group, sheet(1.12, 1.46, i % 2 ? 0.16 : -0.14), paper)
    const side = i % 2 ? 1 : -1
    return {
      mesh,
      path: new THREE.CubicBezierCurve3(
        new THREE.Vector3(side * (2.6 + i * 0.25), 2.3 - i * 0.12, -0.8),
        new THREE.Vector3(side * 1.6, 2.1, 0.9),
        new THREE.Vector3(side * 0.3, 1.5, 0.5),
        new THREE.Vector3(-0.1, -0.66 + i * 0.03, 0)
      ),
      side,
    }
  })
  const landed = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-Math.PI / 2 + 0.28, 0, -0.42)
  )
  const loose = new THREE.Quaternion()
  const angles = new THREE.Euler()
  const seat = seatAt(tray, [-1.2, 0.95, -0.55], [0, 0.55, 0], 0.66)

  return {
    group,
    seat,
    pose: 'throw',
    elevation: 0.22,
    update(story, time) {
      for (const [i, { mesh, path, side }] of letters.entries()) {
        const t = smooth(story, i * 0.1 - 0.12, 0.42 + i * 0.1)
        path.getPoint(t, mesh.position)
        mesh.position.y += (1 - t) * Math.sin(time * 1.1 + i) * 0.08
        loose.setFromEuler(
          angles.set(
            -0.25 + Math.sin(time * 0.8 + i) * 0.16,
            side * (0.4 + (1 - t) * 0.9),
            side * 0.35
          )
        )
        mesh.quaternion.slerpQuaternions(loose, landed, t * t)
        mesh.scale.set(1, 1, 1 - t * 0.85)
      }
    },
  }
}
