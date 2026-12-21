import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as THREE from 'three/webgpu'
import { gravityVertex } from '@/components/cockpit/scene/blackhole/gravity'
import {
  HOME_LAYER,
  type HomeDrift,
} from '@/components/cockpit/scene/player/home-drift'
import {
  downloadModel,
  type FlightModel,
} from '@/components/cockpit/scene/player/model-download'
import { finishModel } from '@/components/cockpit/scene/player/model-finish'
import { WALK_SPEED } from '@/components/cockpit/scene/player/player-constants'
import {
  ejectionLift,
  groundWeight,
  type PlayerState,
  stunDuration,
} from '@/components/cockpit/scene/player/player-physics'
import { Ragdoll } from '@/components/cockpit/scene/player/ragdoll'
import {
  captureBodyPose,
  jets,
  pilotModel,
} from '@/components/cockpit/scene/player/suit-rig'
import { createWindshield } from '@/components/cockpit/scene/player/windshield'
import { disposeSceneGraph } from '@/components/cockpit/scene/three/dispose-helpers'

const STEP = 1 / 120
const RECOVERY = 0.46
const SCALE = 1.15
const ZERO = new THREE.Vector3()
const X = new THREE.Vector3(1, 0, 0)
const Z = new THREE.Vector3(0, 0, 1)

function disposeModel(model: THREE.Group) {
  const skins = new Set<THREE.Skeleton>()
  model.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) skins.add(o.skeleton)
    if (
      o instanceof THREE.Mesh &&
      (o.material instanceof THREE.MeshStandardMaterial ||
        o.material instanceof THREE.MeshStandardNodeMaterial)
    )
      o.material.envMap = null
  })
  for (const skeleton of skins) skeleton.dispose()
  disposeSceneGraph(model)
}

function shipModel(model: THREE.Group) {
  const seat = model.getObjectByName('Socket_Pilot')!
  const scanner = model.getObjectByName('Scanner')!
  const engines = jets(
    ['ExhaustL', 'ExhaustR'].map((name) => model.getObjectByName(name)!),
    3.3
  )
  return { model, seat, scanner, engines, windshield: createWindshield(model) }
}

export function createAstronaut(
  scene: THREE.Scene,
  environment: THREE.Texture,
  library: THREE.WebGPURenderer['library'],
  volume: THREE.Data3DTexture,
  onLoaded: (hasModel: boolean) => void,
  homeVisor?: (
    source: THREE.MeshPhysicalMaterial
  ) => THREE.MeshPhysicalNodeMaterial
) {
  let captured = false
  const falling = new THREE.Group()
  const toAxis = new THREE.Quaternion()
  const basisChange = new THREE.Matrix4()
  falling.matrixAutoUpdate = false
  scene.add(falling)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const reduced =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  let disposed = false
  let pilot: ReturnType<typeof pilotModel> | null = null
  let ship: ReturnType<typeof shipModel> | null = null
  let shipRequested = false
  let doll: Ragdoll | null = null
  let time = 0
  let thrust = 0
  let steering = 0
  let pitch = 0
  let walk = 0
  const worldUp = new THREE.Vector3(0, 1, 0)
  const orientation = new THREE.Quaternion()
  const body = new THREE.Quaternion()
  const saved = new THREE.Quaternion()
  const leanRotation = new THREE.Quaternion()
  const right = new THREE.Vector3()
  const offset = new THREE.Vector3()
  const basis = new THREE.Matrix4()

  function prepare(model: THREE.Group, parent: THREE.Object3D = scene) {
    model.scale.setScalar(SCALE)
    const materials = new Map<THREE.MeshStandardMaterial, THREE.NodeMaterial>()
    model.traverse((o) => {
      if (
        !(
          o instanceof THREE.Mesh &&
          o.material instanceof THREE.MeshStandardMaterial
        )
      )
        return
      const source = o.material
      const isShip = parent === scene
      if (isShip) o.frustumCulled = false
      let mat = materials.get(source)
      if (!mat) {
        source.envMap = environment
        source.envMapIntensity = 0.31
        if (
          source instanceof THREE.MeshPhysicalMaterial &&
          source.transmission
        ) {
          source.transmission = 0
          source.opacity = 0.76
          source.transparent = true
          source.depthWrite = false
          source.metalness = 0.64
          source.color.setHex(0x48250c)
        }
        mat =
          homeVisor &&
          source instanceof THREE.MeshPhysicalMaterial &&
          source.name === '09 | Amber laminate'
            ? homeVisor(source)
            : library.fromMaterial(source)
        if (mat instanceof THREE.MeshPhysicalNodeMaterial)
          finishModel(mat, volume)
        if (isShip) mat.vertexNode = gravityVertex
        materials.set(source, mat)
      }
      o.material = mat
    })
    for (const original of materials.keys()) original.dispose()
    parent.add(model)
  }

  async function load(model: FlightModel, attach: (gltf: GLTF) => void) {
    try {
      const bytes = await downloadModel(model)
      if (disposed) return
      if (!bytes) return onLoaded(false)
      const gltf = await loader.parseAsync(bytes, '')
      if (disposed) return disposeModel(gltf.scene)
      attach(gltf)
      onLoaded(true)
    } catch (error) {
      if (disposed) return
      console.error(`cockpit: could not load ${model}`, error)
      onLoaded(false)
    }
  }

  void load('astronaut', (gltf) => {
    pilot = pilotModel(gltf)
    prepare(pilot.model, falling)
    pilot.model.traverse((o) => {
      o.layers.enable(HOME_LAYER)
    })
  })

  function loadShip() {
    if (shipRequested || disposed) return
    shipRequested = true
    void load('ship', (gltf) => {
      ship = shipModel(gltf.scene)
      prepare(ship.model)
      ship.model.visible = false
    })
  }

  return {
    reducedMotion: reduced,
    loadShip,
    get pilotReady() {
      return !!pilot
    },
    get boardingAnchor() {
      return ship?.scanner
    },
    get readyToBoard() {
      return !!(ship && pilot)
    },
    impact(impulse: THREE.Vector3) {
      // The translational rebound is handled by the planar solver. Only the
      // articulated pose is taken from this free-body simulation.
      doll = new Ragdoll(
        ZERO,
        orientation,
        impulse.clone().clampLength(3, 10),
        STEP,
        pilot ? captureBodyPose(pilot.model) : undefined
      )
      saved.copy(orientation)
    },
    reset() {
      doll = null
      thrust = steering = pitch = walk = 0
    },
    update(
      dt: number,
      player: PlayerState,
      started: boolean,
      drive = 0,
      steer = 0,
      home?: HomeDrift,
      deathElapsed = 0
    ) {
      const { forward, position, up, phase, aboard } = player
      if (phase === 'dead') {
        // Keep the seat and suit together as the horizon takes the hull.
        // Stretch along the radial axis in world space, even in reverse.
        if (ship && aboard && !captured) falling.add(ship.model)
        captured = true
        const t = reduced
          ? 1
          : THREE.MathUtils.smoothstep(deathElapsed, 0, 0.62)
        falling.visible = t < 1
        toAxis.setFromUnitVectors(Z, offset.copy(position).normalize())
        basisChange.makeRotationFromQuaternion(toAxis)
        const width = (1 - t) ** 2
        const radial = (1 + t * 3.5) * (1 - t)
        falling.matrix
          .makeScale(width, width, radial)
          .premultiply(basisChange)
          .multiply(basisChange.transpose())
          .setPosition(offset.copy(position).multiplyScalar(1 - t - radial))
        falling.matrixWorldNeedsUpdate = true
        return
      }
      if (captured) {
        captured = false
        falling.visible = true
        falling.matrix.identity()
        falling.matrixWorldNeedsUpdate = true
        if (ship?.model.parent === falling) scene.add(ship.model)
      }
      if (!reduced) time += dt
      right.crossVectors(up, forward).normalize()
      orientation.setFromRotationMatrix(basis.makeBasis(right, up, forward))
      const flying = phase === 'flying'
      const landed = phase === 'landed'
      const departure =
        phase === 'transitioning' && player.transitionTarget === 'flying'
      const grounded = groundWeight(player)
      const liftBurn = departure ? 0.58 : 0
      const burn = flying ? drive : liftBurn
      thrust = THREE.MathUtils.damp(thrust, Math.max(0, burn), 14, dt)
      const lean = reduced ? 0 : 1
      steering = THREE.MathUtils.damp(
        steering,
        flying || landed ? steer * lean : 0,
        11,
        dt
      )
      pitch = THREE.MathUtils.damp(pitch, burn * lean, 10, dt)
      const pace = landed ? player.velocity.dot(forward) / WALK_SPEED : 0
      walk = THREE.MathUtils.damp(
        walk,
        Math.sign(pace) * Math.sqrt(Math.abs(pace)),
        16,
        dt
      )
      if (ship) {
        const { model, scanner, engines } = ship
        model.visible = started
        if (aboard) {
          model.quaternion.copy(orientation)
          model.rotateZ(steering * 0.19)
          model.rotateX(pitch * 0.048)
          model.position.copy(position)
        } else {
          model.rotation.set(
            0,
            Math.atan2(player.shipForward.x, player.shipForward.z),
            0
          )
          model.position.copy(player.shipPosition)
        }
        model.position.add(
          offset
            .copy(worldUp)
            .applyQuaternion(model.quaternion)
            .multiplyScalar(-1.54 * SCALE)
        )
        ship.windshield.update(player, reduced)
        scanner.rotation.y = Math.sin(time * 0.68) * 0.7
        for (const flame of engines) {
          flame.visible = aboard && flying && thrust > 0.035
          flame.scale.y = thrust * (1 + 0.07 * Math.sin(time * 32))
        }
      }
      if (!pilot) return
      const suit = pilot.model
      let recovery = 0
      const duration = stunDuration(player)
      if (aboard && ship) {
        ship.seat.getWorldPosition(suit.position)
        suit.quaternion.copy(ship.model.quaternion)
      } else {
        body.copy(orientation)
        if (flying || landed) {
          body.multiply(
            leanRotation.setFromAxisAngle(Z, steering * (landed ? 0.035 : 0.22))
          )
          body.multiply(
            leanRotation.setFromAxisAngle(X, pitch * (pitch < 0 ? 0.39 : 0.22))
          )
        }
        if (phase === 'stunned' && doll) {
          const until = Math.min(
            reduced ? 0.085 : duration - RECOVERY,
            player.stunElapsed
          )
          while (doll.age + STEP <= until) doll.step(STEP)
          if (player.stunElapsed < duration - RECOVERY) {
            doll.orientation(saved)
            if (reduced) saved.slerp(orientation, 0.87)
            body.copy(saved)
          } else {
            recovery =
              1 -
              THREE.MathUtils.smoothstep(
                player.stunElapsed,
                duration - RECOVERY,
                duration
              )
            body.slerp(saved, recovery)
          }
        } else doll = null
        // A short vertical arc clears the nose and the skids. The player
        // controls and the camera reference remain on the flight plane.
        const lift = player.ejected
          ? ejectionLift(player.stunElapsed) * (reduced ? 0.32 : 1)
          : 0
        if (home) {
          body.slerp(home.rotation, home.weight)
          home.doll.orientation(home.frame)
          home.frame.invert().premultiply(body)
        }
        suit.quaternion.copy(body)
        suit.position
          .copy(position)
          .addScaledVector(
            up,
            lift +
              0.57 -
              0.64 * grounded +
              0.045 * Math.sin(time * 1.65) * (1 - grounded) +
              lean *
                grounded *
                Math.abs(walk) *
                (0.075 * Math.sin(player.stride) ** 2 - 0.09)
          )
        if (home) suit.position.lerp(home.center, home.weight)
        suit.position.add(offset.set(0, -1.12, 0).applyQuaternion(body))
      }
      pilot.pose(reduced ? 0 : dt, {
        aboard,
        thrust: !aboard && (flying || departure) ? thrust : 0,
        ground: grounded,
        stride: player.stride,
        walk: walk * grounded,
        steering,
        doll: recovery > 0 ? null : doll,
        blend: recovery,
        home,
      })
    },
    dispose() {
      disposed = true
      scene.remove(falling)
      if (pilot) {
        falling.remove(pilot.model)
        pilot.dispose()
        disposeModel(pilot.model)
      }
      if (ship) {
        ship.windshield.dispose()
        ship.model.removeFromParent()
        disposeModel(ship.model)
      }
    },
  }
}
