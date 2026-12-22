import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  downloadModel,
  type FlightModel,
} from '@/components/cockpit/scene/player/model-download'
import { bookExhibit } from '@/components/landing/flight/exhibits/book'
import { droneExhibit } from '@/components/landing/flight/exhibits/drone'
import { editorExhibit } from '@/components/landing/flight/exhibits/editor'
import {
  gymExhibit,
  repetition,
} from '@/components/landing/flight/exhibits/gym'
import { inboxExhibit } from '@/components/landing/flight/exhibits/inbox'
import { portalExhibit } from '@/components/landing/flight/exhibits/portal'
import { shipExhibit } from '@/components/landing/flight/exhibits/ship'
import { threadExhibit } from '@/components/landing/flight/exhibits/thread'
import { storyAt } from '@/components/landing/flight/flight-path'
import {
  createPaints,
  createTextures,
  type Exhibit,
  mix,
  type PoseName,
  smooth,
} from '@/components/landing/flight/kit'
import { createMoon } from '@/components/landing/flight/moon'
import {
  bakeSky,
  bakeStudio,
  createStars,
} from '@/components/landing/flight/sky'
import { createSuit } from '@/components/landing/flight/suit'
import type { featuredProjects } from '@/lib/data/home-projects'

type ProjectId = ReturnType<typeof featuredProjects>[number]['id']

export type FlightFrame = {
  /** -1 opening, 0–7 projects, 8 over the Moon, 9 on the ground. */
  stop: number
  time: number
  /** Stops per second, for star streaks. */
  speed: number
  pointer: { x: number; y: number }
  /** The empty area of the contact section, in pixels from the viewport. */
  pad: { x: number; y: number; height: number }
}

type Station = {
  target: THREE.Vector3
  eye: THREE.Vector3
  /** Direction from the target to the camera. */
  from: THREE.Vector3
  distance: number
  /** Horizontal and vertical screen shift that leaves room for the text. */
  shift: THREE.Vector2
}

const SPACING = 27
const FOV = 36
const HIPS = 0.86
const FOG = 0.03
const UP = new THREE.Vector3(0, 1, 0)
const SUN = new THREE.Vector3(-0.86, 0.27, 0.36).normalize()
const STUDIO = new THREE.Vector3(0.5, 0.72, 0.62).normalize()

async function loadModel(name: FlightModel) {
  const bytes = await downloadModel(name)
  if (!bytes) throw new Error(`Could not download ${name}`)
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes, '')
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    node.castShadow = true
    node.receiveShadow = true
    const { material } = node
    if (
      material instanceof THREE.MeshPhysicalMaterial &&
      material.transmission
    ) {
      material.transmission = 0
      material.opacity = 0.72
      material.transparent = true
      material.metalness = 0.6
      material.color.setHex(0x48250c)
    }
  })
  return scene
}

export async function createFlightScene(
  canvas: HTMLCanvasElement,
  projects: readonly ProjectId[],
  compact: boolean,
  onProgress: (loaded: number) => void
) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 260)
  const sky = bakeSky(renderer)
  const studio = bakeStudio(renderer)
  scene.background = sky.texture
  scene.environment = studio.texture
  const fog = new THREE.FogExp2(0x05060a, FOG)
  scene.fog = fog
  const stars = createStars(compact ? 2200 : 4200)
  scene.add(stars.lines)

  const key = new THREE.DirectionalLight(0xffe8cf, 2.6)
  key.castShadow = true
  key.shadow.mapSize.setScalar(compact ? 1024 : 2048)
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.025
  key.shadow.radius = 4
  Object.assign(key.shadow.camera, {
    left: -4.5,
    right: 4.5,
    top: 4.5,
    bottom: -4.5,
    near: 1,
    far: 34,
  })
  const rim = new THREE.DirectionalLight(0x6fa8ff, 1.5)
  scene.add(key, key.target, rim, rim.target)

  function dispose() {
    scene.traverse((node) => {
      if (
        !(
          node instanceof THREE.Mesh ||
          node instanceof THREE.Points ||
          node instanceof THREE.LineSegments
        )
      )
        return
      node.geometry.dispose()
      for (const material of [node.material].flat()) {
        for (const value of Object.values(material))
          if (value instanceof THREE.Texture) value.dispose()
        material.dispose()
      }
      if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose()
      if (node instanceof THREE.InstancedMesh) node.dispose()
    })
    key.dispose()
    sky.dispose()
    studio.dispose()
    renderer.dispose()
  }

  try {
    const manager = new THREE.LoadingManager()
    const workshop = {
      paints: createPaints(),
      texture: createTextures(manager, compact),
    }
    const [pilot, orbiter] = await Promise.all([
      loadModel('astronaut'),
      loadModel('ship'),
    ])
    onProgress(0.35)
    const builders: Record<ProjectId, () => Exhibit> = {
      droneclean: () => droneExhibit(workshop),
      video_editor: () => editorExhibit(workshop),
      portico: () => portalExhibit(workshop),
      portfolio_cockpit: () => shipExhibit(workshop, orbiter),
      filo: () => threadExhibit(workshop),
      miniform: () => inboxExhibit(workshop),
      maestro: () => bookExhibit(workshop),
      gymtree: () => gymExhibit(workshop),
    }
    const exhibits = projects.map((id) => builders[id]())
    const suit = createSuit(pilot)
    scene.add(suit.root)

    const last = exhibits.length
    const site = new THREE.Vector3(6, -26, -last * SPACING - 95)
    const moon = createMoon(compact ? 190 : 260, studio.texture)
    moon.group.position.copy(site)
    scene.add(moon.group)

    // Station i is stored at i + 1, after the opening.
    const stations: Station[] = Array.from({ length: last + 3 }, () => ({
      target: new THREE.Vector3(),
      eye: new THREE.Vector3(),
      from: new THREE.Vector3(0, 0, 1),
      distance: 10,
      shift: new THREE.Vector2(),
    }))
    const station = (index: number) => {
      const found =
        stations[THREE.MathUtils.clamp(index + 1, 0, stations.length - 1)]
      if (!found) throw new Error('Empty flight plan')
      return found
    }
    for (const [i, { group }] of exhibits.entries()) {
      group.position.set(
        Math.sin(i * 1.9) * 7,
        Math.cos(i * 1.35) * 3.4,
        -i * SPACING
      )
      scene.add(group)
    }

    let width = 1
    let height = 1
    let portrait = false
    const tangent = Math.tan(THREE.MathUtils.degToRad(FOV / 2))

    function resize(nextWidth: number, nextHeight: number, ratio: number) {
      width = nextWidth
      height = nextHeight
      portrait = width < 800 || width / height < 0.9
      renderer.setPixelRatio(ratio)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      for (const [i, { group, elevation = 0.1 }] of exhibits.entries()) {
        const stop = station(i)
        const side = i % 2 ? -1 : 1
        stop.distance = Math.max(
          4.7 / (2 * tangent * camera.aspect * (portrait ? 1 : 0.5)),
          3.7 / (2 * tangent * (portrait ? 0.46 : 0.68))
        )
        stop.from.set(side * -0.16, elevation, 1).normalize()
        stop.target.copy(group.position)
        stop.eye.copy(stop.target).addScaledVector(stop.from, stop.distance)
        stop.shift.set(
          portrait ? 0 : side * width * 0.205,
          portrait ? -height * 0.19 : 0
        )
      }
      const opening = station(-1)
      opening.target.copy(station(0).target)
      opening.eye.copy(station(0).eye).add(new THREE.Vector3(3, -2, 34))
      const over = station(last)
      over.eye.copy(site).add(new THREE.Vector3(-14, 21, 58))
      over.target.copy(site).add(new THREE.Vector3(0, portrait ? 13 : 12, -30))
      over.distance = 20
      over.from.subVectors(over.eye, over.target).normalize()
    }

    const eye = new THREE.Vector3()
    const look = new THREE.Vector3()
    const pass = new THREE.Vector3()
    const approach = new THREE.Vector3()
    const forward = new THREE.Vector3()
    const right = new THREE.Vector3()
    const above = new THREE.Vector3()
    const curve = new THREE.CubicBezierCurve3()

    function placeCamera(i: number, t: number, frame: FlightFrame) {
      const a = station(i)
      const b = station(i + 1)
      const landing = i === last
      if (landing) {
        // The astronaut fills the space the contact section leaves for them.
        const size = Math.max(120, frame.pad.height)
        b.distance = (2.15 * height) / (2 * tangent * size)
        b.target.copy(site).y += 0.95
        b.from.set(0.12, 0.05, 1).normalize()
        b.eye.copy(b.target).addScaledVector(b.from, b.distance)
        b.shift.set(frame.pad.x - width / 2, frame.pad.y - height / 2)
      }
      const side = i % 2 ? 1 : -1
      if (i < 0) pass.lerpVectors(a.eye, b.eye, 0.4)
      else if (landing) pass.copy(site).add(approach.set(-9, 9, 40))
      else {
        // Skim the exhibit on the text's side while flying past it.
        pass.copy(a.target)
        pass.x += portrait ? side * 1.4 : side * 5.4
        pass.y += portrait ? -3.4 : 1.5
      }
      approach
        .copy(b.eye)
        .addScaledVector(b.from, landing ? 7 : b.distance * 0.9)
      if (landing) approach.y += 2.4
      curve.v0.copy(a.eye)
      curve.v1.copy(pass)
      curve.v2.copy(approach)
      curve.v3.copy(b.eye)
      // Linger at both ends of a leg, where the text is being read.
      const along = t - (Math.sin(2 * Math.PI * t) / (2 * Math.PI)) * 0.82
      curve.getPoint(along, eye)
      look.lerpVectors(a.target, b.target, smooth(along, 0.08, 0.62))

      const cruise = Math.sin(Math.PI * t) ** 2
      camera.fov = FOV + (landing ? 4 : 17) * cruise
      const drift = 0.35 * (1 - cruise)
      camera.position.copy(eye)
      camera.up.copy(UP)
      camera.lookAt(look)
      camera.translateX(frame.pointer.x * drift)
      camera.translateY(-frame.pointer.y * drift * 0.7)
      camera.lookAt(look)
      camera.rotateZ(landing ? 0 : side * 0.24 * cruise)

      const settle = smooth(t, 0.35, 0.9)
      const shiftX = mix(a.shift.x, b.shift.x, settle)
      const shiftY = mix(a.shift.y, b.shift.y, settle)
      camera.setViewOffset(width, height, -shiftX, -shiftY, width, height)
      camera.updateMatrixWorld()
      right.setFromMatrixColumn(camera.matrixWorld, 0)
      above.setFromMatrixColumn(camera.matrixWorld, 1)
      forward.setFromMatrixColumn(camera.matrixWorld, 2).negate()
      return cruise
    }

    const spot = new THREE.Vector3()
    const spotScale = new THREE.Vector3()
    const spotTurn = new THREE.Quaternion()
    const cruisePoint = new THREE.Vector3()
    const flightTurn = new THREE.Quaternion()
    const basis = new THREE.Matrix4()
    const roll = new THREE.Quaternion()
    const back = new THREE.Vector3()

    /** Where the astronaut rests at a stop. Returns the pose to hold there. */
    function restAt(index: number): PoseName {
      const exhibit = exhibits[index]
      if (exhibit) {
        exhibit.seat.updateWorldMatrix(true, false)
        exhibit.seat.matrixWorld.decompose(spot, spotTurn, spotScale)
        return exhibit.pose
      }
      spotTurn.copy(flightTurn)
      spotScale.setScalar(0.72)
      if (index < 0) {
        spot
          .copy(station(-1).eye)
          .addScaledVector(right, portrait ? 0.9 : 2.2)
          .addScaledVector(above, 1.5)
          .addScaledVector(forward, 0.5)
        return 'fly'
      }
      const over = station(last)
      spot
        .copy(over.eye)
        .addScaledVector(forward, 13)
        .addScaledVector(right, portrait ? 6 : -4.4)
        .addScaledVector(above, portrait ? 3 : -1.6)
      spotTurn.setFromEuler(new THREE.Euler(0.25, 0.5, -0.4))
      spotScale.setScalar(1)
      return 'drift'
    }

    function placeSuit(i: number, t: number, frame: FlightFrame) {
      const leave = smooth(t, 0.05, 0.36)
      const arrive = smooth(t, 0.6, 0.96)
      cruisePoint
        .copy(camera.position)
        .addScaledVector(forward, portrait ? 8.4 : 6.2)
        .addScaledVector(right, Math.sin(t * 5 + i) * (portrait ? 0.35 : 0.9))
        .addScaledVector(above, -0.45 + Math.cos(t * 4) * 0.3)
      back.copy(above).negate()
      basis.makeBasis(right.clone().negate(), forward, back)
      flightTurn.setFromRotationMatrix(basis)
      flightTurn.multiply(
        roll.setFromAxisAngle(UP, Math.PI * 2 * smooth(t, 0.34, 0.66))
      )
      flightTurn.multiply(roll.setFromAxisAngle(right.set(1, 0, 0), -0.32))
      right.setFromMatrixColumn(camera.matrixWorld, 0)

      const from = restAt(i)
      const { root } = suit
      root.position.copy(spot).lerp(cruisePoint, leave)
      root.quaternion.copy(spotTurn).slerp(flightTurn, leave)
      root.scale.copy(spotScale)

      if (i === last) {
        // Descent: come in high, turn to face the camera, touch down.
        const near = smooth(t, 0.12, 0.62)
        const fall = 1 - smooth(t, 0.4, 0.97)
        spot.copy(site)
        spot.y += HIPS + 11 * fall ** 1.6
        spot.x += Math.sin(fall * 5) * 0.5 * fall
        root.position.lerp(spot, near)
        spotTurn.setFromEuler(new THREE.Euler(0.2 * fall, 0.1, 0.12 * fall))
        root.quaternion.slerp(spotTurn, near)
        root.scale.setScalar(1)
        suit.pose(
          'drift',
          'wave',
          smooth(t, 0.72, 0.98),
          frame.time,
          near * (1 - smooth(t, 0.9, 0.985)),
          0
        )
        return
      }

      const to = restAt(i + 1)
      root.position.lerp(spot, arrive)
      root.quaternion.slerp(spotTurn, arrive)
      root.scale.lerp(spotScale, arrive)
      const effort = repetition(frame.time)
      const thrust = Math.max(0, leave - arrive)
      if (t < 0.5) suit.pose(from, 'fly', leave, frame.time, thrust, effort)
      else suit.pose('fly', to, arrive, frame.time, thrust, effort)
    }

    const grip = new THREE.Vector3()
    const hand = new THREE.Vector3()
    const hands = ['HandL', 'HandR'].flatMap(
      (name) => pilot.getObjectByName(name) ?? []
    )
    /** Between arrival and departure the prop follows the two gloves. */
    function carryProp(i: number, t: number) {
      const index = t < 0.5 ? i : i + 1
      const exhibit = exhibits[index]
      if (!exhibit?.prop) return
      const held = t < 0.5 ? 1 - smooth(t, 0, 0.12) : smooth(t, 0.88, 0.97)
      grip.set(0, 0, 0)
      for (const glove of hands)
        grip.addScaledVector(glove.getWorldPosition(hand), 1 / hands.length)
      exhibit.group.worldToLocal(grip)
      grip.y += 0.06
      exhibit.prop.position.lerp(grip, held)
    }

    const light = new THREE.Vector3()
    function render(frame: FlightFrame) {
      const stop = THREE.MathUtils.clamp(frame.stop, -1, last + 1)
      const i = Math.min(last, Math.floor(stop))
      const t = stop - i
      for (const [index, exhibit] of exhibits.entries()) {
        // The next stop is already visible, small, at the end of the lane.
        exhibit.group.visible = index >= i - 1 && index <= i + 2
        if (index === i || index === i + 1)
          exhibit.update(storyAt(stop, index), frame.time)
      }
      const cruise = placeCamera(i, t, frame)
      placeSuit(i, t, frame)
      carryProp(i, t)

      const lunar = smooth(stop, last - 0.6, last + 0.1)
      const descent = Math.max(0, stop - last)
      moon.group.visible = stop > last - 1
      fog.density = mix(FOG, 0.0055, lunar)
      scene.backgroundIntensity = mix(1, 0.45, lunar)
      scene.backgroundRotation.y = 0.9 - stop * 0.16
      scene.environmentIntensity = mix(0.85, 0.4, lunar)
      if (moon.group.visible) {
        // Earthrise, timed with the descent.
        const risen = smooth(descent, 0.35, 1)
        moon.earth.position.set(
          portrait ? -1 : -24,
          mix(-34, portrait ? 4 : 10, risen),
          -96
        )
        moon.earth.scale.setScalar(portrait ? 0.5 : 0.85)
        moon.update(
          descent,
          frame.time,
          height * renderer.getPixelRatio() * 0.9
        )
      }

      light.copy(STUDIO).lerp(SUN, lunar).normalize()
      key.target.position.copy(
        stop > last ? suit.root.position : station(Math.round(stop)).target
      )
      if (stop > last) key.target.position.y = site.y + 0.8
      key.position.copy(key.target.position).addScaledVector(light, 17)
      key.intensity = mix(2.6, 4.2, lunar)
      rim.target.position.copy(key.target.position)
      rim.position
        .copy(rim.target.position)
        .add(light.set(mix(-7, 6, lunar), 3, -8))
      rim.intensity = mix(1.5, 0.07, lunar)

      stars.uniforms.eye.value.copy(camera.position)
      const rush = Math.min(1, Math.abs(frame.speed) * 0.9) * cruise
      stars.uniforms.streak.value.copy(forward).multiplyScalar(0.05 + rush * 7)
      stars.uniforms.gain.value = mix(1.25, 1.7, rush) * mix(1, 0.7, lunar)
      renderer.render(scene, camera)
    }

    // Wait for the screenshots, but not forever: a very slow one appears on
    // its screen later instead of holding back the whole flight.
    await new Promise<void>((resolve) => {
      manager.onProgress = (_url, loaded, total) =>
        onProgress(0.35 + (0.3 * loaded) / total)
      const timeout = setTimeout(resolve, 8000)
      manager.onLoad = () => {
        clearTimeout(timeout)
        resolve()
      }
    })
    manager.onProgress = () => {
      // Ignore late textures once compilation begins.
    }
    await renderer.compileAsync(scene, camera)
    onProgress(0.75)
    // Upload each stop's buffers and images now, one per task, not mid-scroll.
    resize(64, 64, 1)
    for (let stop = 0; stop <= last + 1; stop++) {
      await new Promise((resolve) => setTimeout(resolve))
      render({
        stop,
        time: 0,
        speed: 0,
        pointer: { x: 0, y: 0 },
        pad: { x: 32, y: 32, height: 30 },
      })
      onProgress(0.75 + (0.25 * (stop + 1)) / (last + 2))
    }
    return {
      resize,
      render,
      dispose,
      set shadows(enabled: boolean) {
        key.castShadow = enabled
      },
    }
  } catch (error) {
    dispose()
    throw error
  }
}
