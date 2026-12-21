import { uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'
import {
  counterImageVertex,
  gravityVertex,
  labelAnchor,
} from '@/components/cockpit/scene/blackhole/gravity'
import { disposeSceneGraph } from '@/components/cockpit/scene/three/dispose-helpers'
import {
  createAtmosphereMaterial,
  createRingMaterial,
  createSurfaceMaterial,
  createWeather,
} from '@/components/cockpit/scene/three/planet-materials'
import { buildLabelTexture } from '@/components/cockpit/scene/three/textures'
import type {
  CockpitSectionId,
  PlanetSection,
} from '@/lib/data/cockpit-sections'

export type PlanetEntry = {
  group: THREE.Group
  mesh: THREE.Mesh<
    THREE.SphereGeometry,
    THREE.MeshStandardMaterial | THREE.MeshStandardNodeMaterial
  >
  arc?: THREE.Mesh
  data: PlanetSection
  moon?: THREE.Group
  landMesh: THREE.Mesh | null
  sprite: THREE.Sprite
  spriteMaterial: THREE.SpriteMaterial | THREE.SpriteNodeMaterial
  orbit: {
    radius: number
    phase: number
    angularSpeed: number
    y: number
  }
  /** Position at the end of the previous update. A landed player uses the
   *  `group.position - prevPosition` delta to translate with the planet. */
  prevPosition: THREE.Vector3
  /** `group.rotation.y` before the current frame's self-spin was applied —
   *  lets a landed player rotate with the surface instead of sliding on it. */
  prevRotationY: number
}

type PlanetsBundle = {
  planets: PlanetEntry[]
  update(dt: number): void
  frameLabels(camera: THREE.PerspectiveCamera, frustum?: THREE.Frustum): void
  /** Angle every planet has swept since mount. The mini radar rotates the
   *  static section positions by it so blips track the meshes. */
  getOrbitAngle(): number
  updateLabels(labels: Record<CockpitSectionId, string>): void
  dispose(): void
}

// Uniform angular speed for every planet — keeps relative angles constant
// so orbits never cross. One lap ≈ 90s.
const ORBIT_ANGULAR_SPEED = (2 * Math.PI) / 90

function buildPlanet(
  section: PlanetSection,
  volume: THREE.Data3DTexture,
  label: string,
  clock: THREE.UniformNode<'float'>
): PlanetEntry {
  const group = new THREE.Group()
  group.position.set(section.pos[0], section.pos[1], section.pos[2])

  const smoothSphere = section.ring === true || section.isEarth === true
  const geometry = new THREE.SphereGeometry(
    section.radius,
    smoothSphere ? 80 : 96,
    smoothSphere ? 56 : 64
  )
  const material = createSurfaceMaterial(section, volume, clock)
  const mesh = new THREE.Mesh(geometry, material)
  group.add(mesh)

  let landMesh: THREE.Mesh | null = null
  if (section.isEarth || section.id === 'skills') {
    const shell = new THREE.SphereGeometry(
      section.radius * (section.isEarth ? 1.014 : 1.085),
      64,
      44
    )
    landMesh = new THREE.Mesh(shell, createWeather(section, volume, clock))
    group.add(landMesh)
  }
  if (section.id !== 'about') {
    const atmoGeo = new THREE.SphereGeometry(section.radius * 1.055, 48, 32)
    group.add(new THREE.Mesh(atmoGeo, createAtmosphereMaterial(section)))
  }
  let moon: THREE.Group | undefined
  if (section.isEarth || section.id === 'projects') {
    const plane = new THREE.Group()
    plane.rotation.z = section.isEarth ? 0.39 : -0.52
    group.add(plane)
    moon = new THREE.Group()
    moon.rotation.y = section.isEarth ? 0.22 : 2.4
    plane.add(moon)
    const satellite = new THREE.Mesh(
      new THREE.IcosahedronGeometry(section.isEarth ? 2.04 : 0.94, 3),
      new THREE.MeshStandardNodeMaterial({
        color: 0xbdb7b2,
        roughness: 1,
        flatShading: true,
      })
    )
    satellite.position.x = section.radius * 1.63
    moon.add(satellite)
  }

  if (section.ring) {
    const ringGeo = new THREE.RingGeometry(
      section.radius * 1.3,
      section.radius * 1.98,
      128,
      8
    )
    const ringMat = createRingMaterial(section.radius)
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.set(Math.PI / 2 - 0.28, 0.2, 0)
    group.add(ring)
  }

  group.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return
    // A ray can reach us from a mesh outside the straight-view frustum.
    part.frustumCulled = false
    part.material.vertexNode = gravityVertex
  })

  const counterImage = createSurfaceMaterial(section, volume, clock)
  counterImage.vertexNode = counterImageVertex
  counterImage.side = THREE.DoubleSide
  // The secondary Einstein arc is a narrow sliver near the photon ring and
  // only exists when the planet lies behind Gargantua within the lens cone.
  const arc = new THREE.Mesh(
    new THREE.SphereGeometry(section.radius, 48, 32),
    counterImage
  )
  arc.frustumCulled = false
  arc.visible = false
  group.add(arc)

  const labelTex = buildLabelTexture(label)
  const spriteMaterial = new THREE.SpriteNodeMaterial({
    map: labelTex,
    transparent: true,
    depthWrite: false,
  })
  spriteMaterial.positionNode = labelAnchor
  const sprite = new THREE.Sprite(spriteMaterial)
  sprite.renderOrder = 12
  sprite.frustumCulled = false
  sprite.scale.set(12, 3, 1)
  sprite.position.y = section.radius + 4
  group.add(sprite)

  const x = section.pos[0]
  const z = section.pos[2]
  const radius = Math.hypot(x, z)
  const phase = Math.atan2(z, x)
  const orbit = {
    radius,
    phase,
    angularSpeed: ORBIT_ANGULAR_SPEED,
    y: section.pos[1],
  }

  return {
    group,
    mesh,
    arc,
    data: section,
    landMesh,
    ...(moon ? { moon } : {}),
    sprite,
    spriteMaterial,
    orbit,
    prevPosition: group.position.clone(),
    prevRotationY: group.rotation.y,
  }
}

type CreatePlanetsOptions = {
  volume: THREE.Data3DTexture
  sections: readonly PlanetSection[]
  labels: Record<CockpitSectionId, string>
}

// Conservative upper bound matching `gravity.ts` (`smoothstep(48^2, 112^2)`).
const COUNTER_IMAGE_IMPACT_LIMIT = 112

// Build all planets for the given sections, add them to the scene and
// return an update/dispose handle.
export function createPlanets(
  scene: THREE.Scene,
  { sections, labels, volume }: CreatePlanetsOptions
): PlanetsBundle {
  const planets: PlanetEntry[] = []
  const labelRay = new THREE.Vector3()
  const closest = new THREE.Vector3()
  const bhAxis = new THREE.Vector3()
  const toPlanet = new THREE.Vector3()
  const cullSphere = new THREE.Sphere()
  let orbitAngle = 0
  const clock = uniform(0)

  for (const section of sections) {
    const label = labels[section.id] ?? section.id
    const entry = buildPlanet(section, volume, label, clock)
    scene.add(entry.group)
    planets.push(entry)
  }

  return {
    planets,
    frameLabels(camera, frustum) {
      const camDist = camera.position.length()
      const hasAxis = camDist > 1e-4
      if (hasAxis) bhAxis.copy(camera.position).multiplyScalar(-1 / camDist)
      for (const p of planets) {
        let lensed = false
        let showArc = false
        if (hasAxis) {
          toPlanet.subVectors(p.group.position, camera.position)
          const centerAlong = toPlanet.dot(bhAxis)
          const margin =
            p.data.radius * (p.data.ring || p.moon ? 2.1 : 1.15) + 1
          const farEdge = centerAlong + margin
          if (farEdge > 14) {
            const perpSq = Math.max(
              0,
              toPlanet.lengthSq() - centerAlong * centerAlong
            )
            const minPerp = Math.max(0, Math.sqrt(perpSq) - margin)
            const minProjected = (minPerp * camDist) / Math.max(1, farEdge)
            if (minProjected < COUNTER_IMAGE_IMPACT_LIMIT) {
              lensed = true
              showArc = farEdge > camDist
            }
          }
        }
        if (frustum && !lensed) {
          cullSphere.center.copy(p.group.position)
          cullSphere.radius = p.data.radius * 2.15 + 6
          p.group.visible = frustum.intersectsSphere(cullSphere)
        } else {
          p.group.visible = true
        }
        if (p.arc) p.arc.visible = showArc
        if (!p.group.visible) continue

        const distance = p.group.position.distanceTo(camera.position)
        const width = THREE.MathUtils.clamp(distance * 0.182, 8, 41)
        p.sprite.scale.set(width, width / 4, 1)
        // Keep navigation text outside the strongly lensed annulus.
        labelRay.subVectors(p.group.position, camera.position)
        labelRay.y += p.sprite.position.y
        labelRay.normalize()
        const along = -camera.position.dot(labelRay)
        const separation = closest
          .copy(camera.position)
          .addScaledVector(labelRay, along)
          .length()
        const behind = THREE.MathUtils.smoothstep(distance - along, -4, 8)
        const closeUp = THREE.MathUtils.smoothstep(
          distance - p.data.radius,
          6,
          14
        )
        const bend =
          (1 - THREE.MathUtils.smoothstep(separation, 17, 33)) *
          THREE.MathUtils.smoothstep(along, 0, 12)
        p.spriteMaterial.opacity = closeUp * (1 - behind * bend)
        p.sprite.visible = p.spriteMaterial.opacity > 0
      }
    },
    update(dt) {
      clock.value += dt
      orbitAngle = (orbitAngle + ORBIT_ANGULAR_SPEED * dt) % (Math.PI * 2)
      for (const p of planets) {
        if (p.moon) p.moon.rotation.y += dt * (p.data.isEarth ? 0.18 : 0.32)
        p.prevRotationY = p.group.rotation.y
        p.prevPosition.copy(p.group.position)
        p.group.rotation.y += dt * 0.08
        if (p.landMesh) p.landMesh.rotation.y += dt * 0.05
        p.orbit.phase += p.orbit.angularSpeed * dt
        p.group.position.set(
          p.orbit.radius * Math.cos(p.orbit.phase),
          p.orbit.y,
          p.orbit.radius * Math.sin(p.orbit.phase)
        )
      }
    },
    getOrbitAngle() {
      return orbitAngle
    },
    updateLabels(next) {
      for (const p of planets) {
        const oldTex = p.spriteMaterial.map
        const newTex = buildLabelTexture(next[p.data.id] ?? p.data.id)
        p.spriteMaterial.map = newTex
        p.spriteMaterial.needsUpdate = true
        if (oldTex) oldTex.dispose()
      }
    },
    dispose() {
      for (const p of planets) {
        scene.remove(p.group)
        disposeSceneGraph(p.group)
      }
    },
  }
}
