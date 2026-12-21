import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as THREE from 'three/webgpu'
import { gravityVertex } from '@/components/cockpit/scene/blackhole/gravity'
import {
  HOME_LAYER,
  type HomeDrift,
} from '@/components/cockpit/scene/player/home-drift'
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

function buildFallbackAstronaut(accent: THREE.Color) {
  const fallback = new THREE.Group()

  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.3,
  })
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.2,
    metalness: 0.9,
    emissive: accent.clone(),
    emissiveIntensity: 0.3,
  })
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0xe8e8e8,
    roughness: 0.7,
    metalness: 0.1,
  })
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0xbbbbbb,
    roughness: 0.8,
  })
  const packMat = new THREE.MeshStandardMaterial({
    color: 0xaaaaaa,
    roughness: 0.6,
  })
  const chestMat = new THREE.MeshStandardMaterial({
    color: accent.clone(),
    emissive: accent.clone(),
    emissiveIntensity: 0.6,
  })

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 16, 12),
    helmetMat
  )
  helmet.position.y = 1.6
  fallback.add(helmet)

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI, 0, Math.PI),
    visorMat
  )
  visor.position.set(0, 1.6, 0.15)
  visor.rotation.y = -Math.PI / 2
  fallback.add(visor)

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.55), suitMat)
  torso.position.y = 0.8
  fallback.add(torso)

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.3), packMat)
  pack.position.set(0, 0.9, -0.4)
  fallback.add(pack)

  for (const side of [-1, 1] as const) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.9, 0.25), suitMat)
    arm.position.set(side * 0.6, 0.75, 0)
    fallback.add(arm)
  }
  for (const side of [-1, 1] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.9, 0.3), suitMat)
    leg.position.set(side * 0.2, -0.05, 0)
    fallback.add(leg)
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.2, 0.45), bootMat)
    boot.position.set(side * 0.2, -0.55, 0.05)
    fallback.add(boot)
  }

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.02), chestMat)
  chest.position.set(0, 1.1, 0.29)
  fallback.add(chest)

  return fallback
}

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
  accent: string,
  environment: THREE.Texture,
  library: THREE.WebGPURenderer['library'],
  volume: THREE.Data3DTexture,
  onLoaded: (hasModel: boolean) => void,
  homeVisor?: (
    source: THREE.MeshPhysicalMaterial
  ) => THREE.MeshPhysicalNodeMaterial
) {
  const fallback = buildFallbackAstronaut(new THREE.Color(accent))
  let captured = false
  const falling = new THREE.Group()
  const toAxis = new THREE.Quaternion()
  const basisChange = new THREE.Matrix4()
  falling.matrixAutoUpdate = false
  falling.add(fallback)
  scene.add(falling)
  const loader = new GLTFLoader()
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

  loader.load(
    '/models/cockpit/astronaut.glb',
    (gltf) => {
      if (disposed) return disposeModel(gltf.scene)
      pilot = pilotModel(gltf)
      prepare(pilot.model, falling)
      pilot.model.traverse((o) => {
        o.layers.enable(HOME_LAYER)
      })
      fallback.visible = false
      onLoaded(true)
    },
    undefined,
    () => {
      if (!disposed) onLoaded(false)
    }
  )

  function loadShip() {
    shipRequested = true
    loader.load('/models/cockpit/ship.glb', (gltf) => {
      if (disposed) return disposeModel(gltf.scene)
      ship = shipModel(gltf.scene)
      prepare(ship.model)
      ship.model.visible = false
    })
  }

  return {
    reducedMotion: reduced,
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
      if (started && !shipRequested) loadShip()
      if (!reduced) time += dt
      right.crossVectors(up, forward).normalize()
      orientation.setFromRotationMatrix(basis.makeBasis(right, up, forward))
      fallback.quaternion.copy(orientation)
      fallback.position.copy(position)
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
          while (doll.age + STEP <= until) doll.step(STEP, ZERO, ZERO, 0, ZERO)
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
      falling.remove(fallback)
      disposeSceneGraph(fallback)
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
