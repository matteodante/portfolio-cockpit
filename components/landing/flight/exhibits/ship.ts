import * as THREE from 'three'
import {
  canvasTexture,
  type Exhibit,
  mix,
  part,
  seatAt,
  type Workshop,
} from '@/components/landing/flight/kit'

/** Bands and craters are enough at this size; the game has the real planets. */
function planetTexture(
  tones: readonly [string, string, string],
  bands: boolean
) {
  let seed = tones[0].charCodeAt(1) * 97 + tones[1].charCodeAt(3)
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  return canvasTexture(512, 256, (c) => {
    c.fillStyle = tones[0]
    c.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 260; i++) {
      c.globalAlpha = 0.05 + random() * 0.22
      c.fillStyle = tones[random() > 0.5 ? 1 : 2]
      const y = random() * 256
      c.beginPath()
      if (bands) c.rect(0, y, 512, 1 + random() * 11)
      else {
        const radius = 2 + random() ** 3 * 38
        c.ellipse(random() * 512, y, radius * 1.4, radius, 0, 0, Math.PI * 2)
      }
      c.fill()
    }
  })
}

/** Portfolio Cockpit: the ship from the game, among its planets. */
export function shipExhibit({ paints }: Workshop, ship: THREE.Group): Exhibit {
  const group = new THREE.Group()
  const hull = new THREE.Group()
  ship.position.set(0, -1.75, 0)
  hull.add(ship)
  hull.scale.setScalar(0.5)
  group.add(hull)

  const system = new THREE.Group()
  system.rotation.set(0.32, 0, -0.14)
  group.add(system)
  const orbit = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.008, 6, 160).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xff6b35,
      transparent: true,
      opacity: 0.55,
    })
  )
  system.add(orbit)
  const planets = (
    [
      [0.34, ['#a5532d', '#5f2413', '#e19a63'], false],
      [0.27, ['#2f68a8', '#e9e2d2', '#18406e'], false],
      [0.4, ['#cda673', '#8a5c34', '#f0dbb0'], true],
      [0.22, ['#7c5b96', '#3d2850', '#b693cb'], false],
    ] as const
  ).map(([radius, tones, bands], i) => {
    const planet = part(
      system,
      new THREE.SphereGeometry(radius, 36, 24),
      new THREE.MeshStandardMaterial({
        map: planetTexture(tones, bands),
        roughness: 0.75,
      })
    )
    if (bands) {
      const ring = part(
        planet,
        new THREE.TorusGeometry(radius * 1.65, radius * 0.16, 2, 64),
        paints.brass
      )
      ring.rotation.set(1.25, 0.2, 0)
      ring.scale.z = 0.12
    }
    return { planet, phase: (i * Math.PI) / 2 }
  })

  const seat = seatAt(group, [1.25, 0.75, 0.95], [0.1, -0.25, -0.3], 0.62)
  return {
    group,
    seat,
    pose: 'wave',
    elevation: 0.14,
    update(story, time) {
      hull.rotation.set(
        0.1 + Math.sin(time * 0.6) * 0.03,
        mix(-1.05, 0.75, story),
        -0.1 + Math.sin(time * 0.8) * 0.05
      )
      hull.position.y = Math.sin(time * 0.9) * 0.05
      for (const { planet, phase } of planets) {
        const a = phase + story * 2.2 + time * 0.08
        planet.position.set(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2)
        planet.rotation.y = time * 0.25
      }
    },
  }
}
