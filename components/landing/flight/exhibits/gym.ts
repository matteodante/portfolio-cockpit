import * as THREE from 'three'
import {
  block,
  type Exhibit,
  part,
  phone,
  seatAt,
  type Workshop,
} from '@/components/landing/flight/kit'

const RING = 160
const TUBE_SIDES = 8

function hexHead() {
  const shape = new THREE.Shape()
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6
    if (i === 0) shape.moveTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38)
    else shape.lineTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38)
  }
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.42,
    bevelSize: 0.07,
    bevelThickness: 0.08,
    bevelSegments: 4,
  })
    .translate(0, 0, -0.21)
    .rotateY(Math.PI / 2)
}

/** One repetition: a quick push, a pause at the top, a slow return. */
export function repetition(time: number) {
  const t = (time * 0.42) % 1
  if (t < 0.28) return THREE.MathUtils.smootherstep(t, 0, 0.28)
  if (t < 0.45) return 1
  return 1 - THREE.MathUtils.smootherstep(t, 0.45, 0.92)
}

/** GymTree: a set in progress, with the rest timer around it. */
export function gymExhibit(workshop: Workshop): Exhibit {
  const { paints, texture } = workshop
  const group = new THREE.Group()

  const dumbbell = new THREE.Group()
  group.add(dumbbell)
  part(
    dumbbell,
    new THREE.CylinderGeometry(0.065, 0.065, 1.5, 24).rotateZ(Math.PI / 2),
    paints.titanium
  )
  const head = hexHead()
  for (const x of [-0.82, 0.82]) {
    part(dumbbell, head, paints.graphite, x)
    const cap = part(
      dumbbell,
      new THREE.CylinderGeometry(0.19, 0.19, 0.03, 32).rotateZ(Math.PI / 2),
      paints.vermilion,
      x + Math.sign(x) * 0.3
    )
    cap.castShadow = false
  }

  const device = phone(
    workshop,
    texture('/blog/images/gymtree-player.webp', 1080),
    2.5
  )
  device.position.set(1.15, 0, -0.1)
  device.rotation.set(-0.04, -0.34, 0.05)
  group.add(device)

  // A tube is indexed along its length, so its draw range works as a timer.
  const circle = new THREE.CatmullRomCurve3(
    Array.from({ length: 32 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2
      return new THREE.Vector3(Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0)
    }),
    true
  )
  const rest = new THREE.Group()
  rest.position.z = -0.75
  rest.rotation.set(0.1, 0, Math.PI / 2)
  rest.scale.x = -1
  group.add(rest)
  part(
    rest,
    new THREE.TubeGeometry(circle, RING, 0.02, 6, true),
    new THREE.MeshBasicMaterial({
      color: 0xf2ede3,
      transparent: true,
      opacity: 0.14,
    })
  )
  const timer = part(
    rest,
    new THREE.TubeGeometry(circle, RING, 0.045, TUBE_SIDES, true),
    paints.glow
  )

  part(group, block(1.9, 0.14, 1.3, 0.06), paints.rubber, -0.85, -1.42, 0.15)
  part(group, block(1.7, 0.03, 1.1, 0.01), paints.cobalt, -0.85, -1.345, 0.15)

  const seat = seatAt(group, [-0.85, -0.62, 0.15], [0, 0.18, 0], 0.83)
  return {
    group,
    seat,
    pose: 'lift',
    elevation: 0.08,
    prop: dumbbell,
    update(story, time) {
      // It waits on the mat. The scene lifts it once there are hands around it.
      dumbbell.position.set(-0.85, -0.94, 0.5)
      dumbbell.rotation.y = 0.18
      device.position.y = 0.05 + Math.sin(time * 0.9) * 0.04
      timer.geometry.setDrawRange(
        0,
        Math.floor(RING * Math.min(1, story * 1.08)) * TUBE_SIDES * 6
      )
    },
  }
}
