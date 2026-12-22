import type { RefObject } from 'react'
import * as THREE from 'three/webgpu'
import type { FlightSound } from '@/components/cockpit/scene/audio/flight-sound'
import {
  LENS_OUTER,
  SHADOW_RADIUS,
} from '@/components/cockpit/scene/blackhole/blackhole-config'
import { gasDensity } from '@/components/cockpit/scene/blackhole/flow'
import { projectBoardingTip } from '@/components/cockpit/scene/camera/boarding-tip'
import { CAM_UP_LERP } from '@/components/cockpit/scene/camera/camera-constants'
import { updateFollowCamera } from '@/components/cockpit/scene/camera/follow-camera'
import { createOrbitCamera } from '@/components/cockpit/scene/camera/orbit-camera'
import { createAstronaut } from '@/components/cockpit/scene/player/astronaut'
import {
  createHomeDrift,
  HOME_LAYER,
} from '@/components/cockpit/scene/player/home-drift'
import { bindHomeGesture } from '@/components/cockpit/scene/player/home-gesture'
import {
  BH_DEATH_RADIUS,
  DEATH_DURATION,
} from '@/components/cockpit/scene/player/player-constants'
import { createInputController } from '@/components/cockpit/scene/player/player-input'
import {
  canBoard,
  canLand,
  createPlayerState,
  driveAxis,
  ejectionLift,
  groundWeight,
  hitAsteroid,
  hitShip,
  lerpUpToWorld,
  projectForwardOntoUp,
  respawnPlayer,
  stepFlight,
  stepLanded,
  stepStunned,
  stepTransition,
  toggleVehicle,
  tryLand,
  tryTakeoff,
  turnAxis,
  updateNearestLocked,
  updateParkedShip,
} from '@/components/cockpit/scene/player/player-physics'
import { createThrusters } from '@/components/cockpit/scene/player/thrusters'
import { createAsteroids } from '@/components/cockpit/scene/three/asteroids'
import { createBackdropText } from '@/components/cockpit/scene/three/backdrop-text'
import { createExplosion } from '@/components/cockpit/scene/three/explosion'
import { createHomeAurora } from '@/components/cockpit/scene/three/home-aurora'
import { createLights } from '@/components/cockpit/scene/three/lights'
import {
  SCENE_FOG_FAR,
  SCENE_FOG_NEAR,
} from '@/components/cockpit/scene/three/planet-materials'
import { createPlanetNoise } from '@/components/cockpit/scene/three/planet-noise'
import { createPlanets } from '@/components/cockpit/scene/three/planets'
import { createRenderer } from '@/components/cockpit/scene/three/renderer'
import type {
  CockpitSectionId,
  PlanetSection,
} from '@/lib/data/cockpit-sections'
import { resetHud, setHud } from '@/lib/hooks/cockpit-store'
import {
  getInitialQuality,
  hasQualityOverride,
  nextLowerPreset,
  QUALITY_PRESETS,
  REDUCED_RESOLUTION,
  type SceneQuality,
} from '@/lib/utils/scene-quality'

export type AstronautInstance = ReturnType<typeof createAstronaut>
export type ThrustersInstance = ReturnType<typeof createThrusters>
export type PlanetsInstance = ReturnType<typeof createPlanets>

export type BuildWorldRefs = {
  sound: RefObject<FlightSound | null>
  boarding: RefObject<HTMLButtonElement | null>
  astronaut: RefObject<AstronautInstance | null>
  thrusters: RefObject<ThrustersInstance | null>
  planets: RefObject<PlanetsInstance | null>
  locked: RefObject<PlanetSection | null>
  wake?: RefObject<(() => void) | null>
}

export type FlightLoadStage = 'models' | 'shaders' | 'recovery'

export type BuildWorldHandlers = {
  onLoading?: (stage: FlightLoadStage) => void
  onNearChange: (section: PlanetSection | null) => void
  onDockRequest: (section: PlanetSection) => void
  onUnavailable: () => void
  onReady?: (flight: boolean) => void
}

export type BuildWorldArgs = {
  mount: HTMLDivElement
  sections: readonly PlanetSection[]
  labelsRef: RefObject<Record<CockpitSectionId, string>>
  startedRef: RefObject<boolean>
  startedEpochRef?: RefObject<number>
  suspendedRef: RefObject<boolean>
  handlersRef: RefObject<BuildWorldHandlers>
  refs: BuildWorldRefs
}

const FPS_SAMPLE_INTERVAL_MS = 750
const FPS_THRESHOLD = 50
const FPS_SEVERE_THRESHOLD = 28
const ADAPTIVE_GRACE_MS = 1200
const ADAPTIVE_COOLDOWN_MS = 1200

const PLAYER_COLLISION_R = 1.6
const GAS_VOLUME_RADIUS = SHADOW_RADIUS * LENS_OUTER + 1
const WAKE_IDLE_INTERVAL = 1 / 30

const ORBIT_QUANT = (Math.PI / 180) * 0.5
const quantizeAngle = (a: number) => Math.round(a / ORBIT_QUANT) * ORBIT_QUANT

type GameplayWorld = {
  planets: PlanetsInstance
  thrusters: ThrustersInstance
  asteroids: ReturnType<typeof createAsteroids>
  explosion: ReturnType<typeof createExplosion>
}

export function buildWorld(args: BuildWorldArgs): () => void {
  // A pending compile owns the renderer's targets. Recover on a fresh
  // canvas, reusing the GLB downloads, without drawing into a busy pass.
  let cleanup = mountWorld(args, () => {
    cleanup()
    if (args.startedRef.current)
      args.handlersRef.current.onLoading?.('recovery')
    cleanup = mountWorld(args)
  })
  return () => cleanup()
}

function mountWorld(
  args: BuildWorldArgs,
  retryWithWebGL?: () => void
): () => void {
  const {
    mount,
    sections,
    labelsRef,
    startedRef,
    startedEpochRef,
    suspendedRef,
    handlersRef,
    refs,
  } = args

  let disposed = false
  const cleanups: (() => void)[] = []

  // Time only GPU work. Slow downloads must never trigger a second renderer.
  let deadline: number | undefined
  const stopDeadline = () => {
    if (deadline !== undefined) window.clearTimeout(deadline)
    deadline = undefined
  }
  const watchGpu = (ms: number) => {
    if (!retryWithWebGL) return
    deadline = window.setTimeout(() => {
      if (disposed) return
      if (document.hidden) watchGpu(ms)
      else retryWithWebGL()
    }, ms)
  }
  cleanups.push(stopDeadline)

  const runCleanups = () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()
      fn?.()
    }
  }

  const handleFatalLoss = () => {
    if (disposed) return
    disposed = true
    runCleanups()
    handlersRef.current.onUnavailable()
  }

  const boot = async () => {
    const recovery = !retryWithWebGL
    const initialQuality = recovery ? QUALITY_PRESETS.low : getInitialQuality()
    let currentQuality: SceneQuality = initialQuality

    const getWidth = () => Math.max(1, mount.clientWidth || window.innerWidth)
    const getHeight = () =>
      Math.max(1, mount.clientHeight || window.innerHeight)

    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x05060a, SCENE_FOG_NEAR, SCENE_FOG_FAR)

    const camera = new THREE.PerspectiveCamera(
      70,
      getWidth() / getHeight(),
      0.1,
      2000
    )
    camera.position.set(0, 16, -130)
    camera.lookAt(0, 0, 0)

    const deferGameplay = !startedRef.current
    watchGpu(4_000)
    const rendererBundle = await createRenderer({
      mount,
      scene,
      camera,
      initialWidth: getWidth(),
      initialHeight: getHeight(),
      quality: initialQuality,
      forceWebGL: recovery,
      deferWorld: deferGameplay,
      isAborted: () => disposed,
      onDeviceLost: handleFatalLoss,
    })
    stopDeadline()
    if (!rendererBundle || disposed) {
      rendererBundle?.dispose()
      return
    }
    cleanups.push(() => rendererBundle.dispose())

    // WebGL2 fallback runs TSL shaders through GLSL with higher per-fragment
    // cost: step down from high to mid immediately unless explicitly overridden.
    if (
      rendererBundle.backend === 'webgl' &&
      currentQuality.preset === 'high' &&
      !hasQualityOverride()
    ) {
      currentQuality = QUALITY_PRESETS.mid
      rendererBundle.setQuality(currentQuality, getWidth(), getHeight())
    }

    const lights = createLights(scene)
    cleanups.push(() => lights.dispose())

    const volume = createPlanetNoise()
    cleanups.push(() => volume.dispose())
    const drift = createHomeDrift()
    const aurora = createHomeAurora(scene, volume, rendererBundle.stars)
    cleanups.push(() => aurora.dispose())

    const backdropText = createBackdropText(
      scene,
      rendererBundle.renderer,
      volume,
      { deferMesh: deferGameplay }
    )
    cleanups.push(() => backdropText.dispose())

    let renderedFlight: boolean | undefined
    let pendingStaticFrame = false
    let worldCompiled = !rendererBundle.compileWorld
    let compilingWorld = false
    const notifyReady = (flight: boolean) => {
      if (renderedFlight === flight) return
      renderedFlight = flight
      handlersRef.current.onReady?.(flight)
    }
    let wakeLoop: (() => void) | null = null

    const astronaut = createAstronaut(
      scene,
      backdropText.environment,
      rendererBundle.renderer.library,
      volume,
      (hasModel) => {
        if (!hasModel) return handleFatalLoss()
        pendingStaticFrame = true
        wakeLoop?.()
      },
      aurora.visor
    )
    const hero = mount.closest?.<HTMLElement>('#play')
    const toy =
      hero && !astronaut.reducedMotion
        ? bindHomeGesture(
            hero,
            drift,
            () =>
              !(startedRef.current || suspendedRef.current) &&
              astronaut.pilotReady
          )
        : undefined
    if (toy) cleanups.push(toy.dispose)
    refs.astronaut.current = astronaut
    cleanups.push(() => {
      astronaut.dispose()
      refs.astronaut.current = null
    })
    if (disposed) return
    const loadShip = () => {
      if (!(recovery || astronaut.readyToBoard))
        handlersRef.current.onLoading?.('models')
      astronaut.loadShip()
    }
    if (startedRef.current) loadShip()
    if (disposed) return

    let world: GameplayWorld | null = null
    const ensureGameplay = (): GameplayWorld => {
      if (world) return world
      const planets = createPlanets(scene, {
        volume,
        sections,
        labels: labelsRef.current,
      })
      refs.planets.current = planets
      cleanups.push(() => {
        planets.dispose()
        refs.planets.current = null
      })

      const thrusters = createThrusters(scene, '#87dfff')
      refs.thrusters.current = thrusters
      cleanups.push(() => {
        thrusters.dispose()
        refs.thrusters.current = null
      })

      const asteroids = createAsteroids(scene, {
        volume,
        count: 16,
        innerRadius: 12,
        outerRadius: 95,
      })
      cleanups.push(() => asteroids.dispose())

      const explosion = createExplosion(scene)
      cleanups.push(() => explosion.dispose())

      rendererBundle.ensureWorld()
      backdropText.ensureMesh()
      backdropText.update(0, camera.aspect)

      world = { planets, thrusters, asteroids, explosion }
      return world
    }
    if (!deferGameplay) ensureGameplay()

    let player = createPlayerState(undefined, camera.aspect < 0.92)
    const previousPosition = new THREE.Vector3()
    const rockPosition = new THREE.Vector3()
    const rockVelocity = new THREE.Vector3()
    const suitPosition = new THREE.Vector3()
    const gasBounds = new THREE.Sphere(
      new THREE.Vector3(0, 0, 0),
      GAS_VOLUME_RADIUS
    )
    const frustum = new THREE.Frustum()
    const projScreen = new THREE.Matrix4()
    let wakesAge = WAKE_IDLE_INTERVAL
    let wakesVisible = false
    let snapCamera = true
    let deathElapsed = 0
    const orbit = createOrbitCamera()
    const inputCtrl = createInputController({
      onLook: (dx, dy) => {
        if (driveAxis(inputCtrl.input) || turnAxis(inputCtrl.input)) return
        if (player.phase === 'flying' || player.phase === 'landed')
          orbit.drag(dx, dy)
      },
      onVehicleKey: () => {
        if (!astronaut.readyToBoard) return
        const aboard = player.aboard
        previousPosition.copy(player.position)
        toggleVehicle(player)
        if (aboard !== player.aboard) {
          orbit.restore(camera)
          orbit.reset()
          refs.sound.current?.hatch(player.aboard)
        }
        camera.position.add(player.position).sub(previousPosition)
      },
      onDockKey: () => {
        if (player.phase === 'dead' || player.phase === 'stunned') return
        if (suspendedRef.current) return
        const locked = refs.locked.current
        if (locked) handlersRef.current.onDockRequest(locked)
      },
      touchTarget: rendererBundle.renderer.domElement,
      isActive: () =>
        renderedFlight === true && startedRef.current && !suspendedRef.current,
    })
    cleanups.push(() => inputCtrl.dispose())

    let wasStarted = startedRef.current
    let lastStartedEpoch = startedEpochRef?.current ?? 0
    const syncTouchAction = (active: boolean) => {
      if (rendererBundle.renderer.domElement.style) {
        rendererBundle.renderer.domElement.style.touchAction = active
          ? 'none'
          : 'pan-y'
      }
    }
    syncTouchAction(wasStarted)

    const viewport = new THREE.Vector2()
    const boardingPoint = new THREE.Vector3()
    const resize = () => {
      const w = getWidth()
      const h = getHeight()
      if (w === 0 || h === 0) return
      viewport.set(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      backdropText.update(0, camera.aspect)
      rendererBundle.setSize(w, h)
      if (
        suspendedRef.current ||
        (!startedRef.current && astronaut.reducedMotion)
      ) {
        pendingStaticFrame = true
        wakeLoop?.()
      }
    }
    resize()
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(mount)
    cleanups.push(() => resizeObserver.disconnect())

    let raf = 0
    cleanups.push(() => {
      if (raf !== 0) {
        cancelAnimationFrame(raf)
        raf = 0
      }
      resetHud()
    })

    let startedAt = performance.now()
    let last = startedAt
    let nearId: CockpitSectionId | null = null

    let fpsSampleStart = startedAt
    let fpsSampleFrames = 0
    let lastDowngradeAt = 0
    let lastHudAt = 0
    let lastHudPhase = player.phase
    let lastHudNearestId: CockpitSectionId | null = null
    const benchmark =
      new URLSearchParams(window.location.search).get('benchmark') === '1'
    mount.dataset.quality = currentQuality.preset
    mount.dataset.backend = rendererBundle.backend

    const applyRuntimeQuality = (q: SceneQuality) => {
      currentQuality = q
      mount.dataset.quality = q.preset
      rendererBundle.setQuality(q, getWidth(), getHeight())
    }

    const stepGameplay = (
      dt: number,
      nearest: ReturnType<typeof updateNearestLocked>['nearest'],
      activeWorld: GameplayWorld
    ) => {
      const { planets, asteroids, explosion } = activeWorld
      if (player.phase === 'flying')
        lerpUpToWorld(player, 1 - (1 - CAM_UP_LERP) ** (dt * 60))

      const spaceEdge = inputCtrl.consumeSpaceEdge()
      if (spaceEdge) {
        if (player.phase === 'flying') tryLand(player)
        else if (player.phase === 'landed') tryTakeoff(player)
      }

      projectForwardOntoUp(player)

      const activeInput = inputCtrl.input

      if (player.phase === 'flying') {
        stepFlight(player, activeInput, dt, planets.planets)
        if (player.ejected || hitShip(player, dt))
          astronaut.impact(player.impact)
        if (player.phase !== 'flying') return
        if (player.position.length() < BH_DEATH_RADIUS) {
          explosion.spawn(player.position)
          player.phase = 'dead'
          player.lastGravity = 0
          player.velocity.set(0, 0, 0)
          deathElapsed = 0
          return
        }
        const hit = asteroids.checkCollision(
          player.position,
          player.aboard ? 2.45 : PLAYER_COLLISION_R,
          rockPosition
        )
        if (hit !== -1) {
          asteroids.getVelocity(hit, rockVelocity)
          if (hitAsteroid(player, rockPosition, rockVelocity)) {
            astronaut.impact(player.impact)
          }
        }
        return
      }
      if (player.phase === 'stunned') {
        stepStunned(player, dt, planets.planets)
        hitShip(player, dt)
        return
      }
      if (player.phase === 'landed' && nearest) {
        stepLanded(player, activeInput, dt, nearest)
        return
      }
      if (player.phase === 'transitioning') {
        stepTransition(player, dt)
        return
      }
      if (player.phase === 'dead') {
        deathElapsed += dt
        if (deathElapsed < DEATH_DURATION) return
        respawnPlayer(player, camera.aspect < 0.92)
        snapCamera = true
      }
    }

    const renderStandby = (dt: number) => {
      if (!astronaut.pilotReady) return
      updateFollowCamera({
        camera,
        position: player.position,
        forward: player.forward,
        up: player.up,
        phase: player.phase,
        snap: true,
        dt,
      })
      drift.update(camera, viewport.x, viewport.y, dt, false, false)
      astronaut.update(dt, player, false, 0, 0, drift)
      aurora.update(drift.time, viewport.x, viewport.y, 1)
      lights.setDiskGlow(0.5, player.position, 1)
      // The title frame only needs the suit, its lights and a fullscreen
      // sky. Skip Gargantua, orbital simulation and the HUD entirely.
      camera.layers.set(HOME_LAYER)
      rendererBundle.renderer.render(scene, camera)
      camera.layers.set(0)
      notifyReady(false)
    }

    const loop = (now: number) => {
      raf = 0
      if (disposed || compilingWorld) return
      try {
        renderFrame(now)
      } catch (err) {
        console.error('cockpit: failed to render frame', err)
        handleFatalLoss()
      }
    }

    const renderFrame = (now: number) => {
      const isStarted = startedRef.current
      const startedEpoch = startedEpochRef?.current ?? 0
      const startedTransitioned =
        isStarted !== wasStarted || startedEpoch !== lastStartedEpoch
      let forceSingleRender = pendingStaticFrame
      pendingStaticFrame = false
      if (startedTransitioned) {
        renderedFlight = undefined
        if (isStarted) loadShip()
        toy?.clear()
        syncTouchAction(isStarted)
        // Standby and shader compilation must not lower flight quality.
        startedAt = now
        fpsSampleStart = now
        fpsSampleFrames = 0
        // Reset flight state on exit or on a same-frame exit→relaunch toggle.
        if (!isStarted || wasStarted) {
          inputCtrl.reset()
          player = createPlayerState(undefined, camera.aspect < 0.92)
          orbit.restore(camera)
          orbit.reset()
          astronaut.reset()
          deathElapsed = 0
          snapCamera = true
          world?.thrusters.update(1, {
            flying: false,
            speed: 0,
            position: player.position,
            forward: player.forward,
            up: player.up,
          })
          world?.explosion.update(2)
          rendererBundle.wakes.clear()
          wakesAge = WAKE_IDLE_INTERVAL
          wakesVisible = false

          if (nearId !== null) {
            nearId = null
            refs.locked.current = null
            handlersRef.current.onNearChange(null)
          }
          resetHud()
          if (!isStarted) forceSingleRender = true
        }
        wasStarted = isStarted
        lastStartedEpoch = startedEpoch
      }
      if (suspendedRef.current) {
        toy?.clear()
        inputCtrl.reset()
        if (forceSingleRender) {
          if (!isStarted) renderStandby(0)
          else if (renderedFlight) rendererBundle.render()
        }
        return
      }
      const dt = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.05)
      last = now

      // GLB completion wakes the loop. A still poster only needs a new
      // frame after resize or a change to the launch state.
      if (!astronaut.pilotReady) return
      if (!isStarted) {
        renderStandby(astronaut.reducedMotion ? 0 : dt)
        if (!astronaut.reducedMotion) raf = requestAnimationFrame(loop)
        return
      }

      const activeWorld = ensureGameplay()
      // Park the loop until both models exist. Each GLB completion wakes it.
      if (!astronaut.readyToBoard) return
      const { planets, thrusters, asteroids, explosion } = activeWorld

      // One-time parallel shader precompilation (KHR_parallel_shader_compile on
      // WebGL2, createRenderPipelineAsync on WebGPU) after both GLBs, camera,
      // suit/ship visibility and layer 0 are ready. No concurrent RAF or render
      // runs while compiling; onReady(true) still waits for the real first draw.
      if (!worldCompiled && rendererBundle.compileWorld) {
        updateFollowCamera({
          camera,
          position: player.position,
          forward: player.forward,
          up: player.up,
          phase: player.phase,
          dt: 0,
          previousPosition: player.position,
          snap: true,
          aboard: player.aboard,
          reducedMotion: astronaut.reducedMotion,
          orbit,
          moving: false,
          planets: planets.planets,
          ground: groundWeight(player),
        })
        camera.layers.set(0)
        camera.updateMatrixWorld()
        if (drift.weight > 0) {
          drift.update(
            camera,
            viewport.x,
            viewport.y,
            0,
            false,
            astronaut.reducedMotion
          )
          aurora.update(drift.time, viewport.x, viewport.y, drift.weight)
        }
        backdropText.update(0, camera.aspect)
        planets.frameLabels(camera)
        lights.setDiskGlow(0.5, player.position, drift.weight)
        astronaut.update(
          0,
          player,
          true,
          0,
          0,
          drift.weight ? drift : undefined,
          0
        )
        if (!recovery) handlersRef.current.onLoading?.('shaders')
        compilingWorld = true
        watchGpu(7_000)
        void rendererBundle.compileWorld().then(
          () => {
            stopDeadline()
            compilingWorld = false
            worldCompiled = true
            if (disposed) return
            wakeLoop?.()
          },
          (err) => {
            compilingWorld = false
            if (disposed) return
            console.error('cockpit: failed to precompile flight shaders', err)
            handleFatalLoss()
          }
        )
        return
      }

      planets.update(dt)
      updateParkedShip(player, planets.planets, dt)
      asteroids.update(dt)
      explosion.update(dt)

      const { nearest, locked } = updateNearestLocked(player, planets.planets)

      previousPosition.copy(player.position)
      stepGameplay(dt, nearest, activeWorld)
      refs.sound.current?.frame(player, inputCtrl.input, rockPosition)

      const speed = player.velocity.length()
      const drive = driveAxis(inputCtrl.input)
      const steer = turnAxis(inputCtrl.input)
      thrusters.update(dt, {
        flying: player.phase === 'flying' && !player.aboard && drive > 0,
        speed,
        position: player.position,
        forward: player.forward,
        up: player.up,
      })
      const glowPulse = 0.5 + Math.sin(now * 0.00125) * 0.5

      updateFollowCamera({
        camera,
        position: player.position,
        forward: player.forward,
        up: player.up,
        phase: player.phase,
        dt,
        previousPosition,
        snap: snapCamera,
        aboard: player.aboard,
        reducedMotion: astronaut.reducedMotion,
        orbit,
        moving:
          drive !== 0 ||
          steer !== 0 ||
          (player.phase !== 'flying' && player.phase !== 'landed'),
        planets: planets.planets,
        ground: groundWeight(player),
        ejection: player.ejected ? player.stunElapsed : undefined,
      })
      snapCamera = false

      camera.updateMatrixWorld()
      projScreen.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse
      )
      frustum.setFromProjectionMatrix(projScreen)
      if (drift.weight > 0) {
        const skip =
          astronaut.reducedMotion ||
          drive !== 0 ||
          steer !== 0 ||
          player.aboard ||
          orbit.active
        drift.update(camera, viewport.x, viewport.y, dt, true, skip)
        aurora.update(drift.time, viewport.x, viewport.y, drift.weight)
      }
      backdropText.update(dt, camera.aspect, camera, frustum)
      planets.frameLabels(camera, frustum)
      const activeDrift = drift.weight ? drift : undefined
      lights.setDiskGlow(glowPulse, player.position, activeDrift?.weight)
      astronaut.update(
        dt,
        player,
        isStarted,
        drive,
        steer,
        activeDrift,
        deathElapsed
      )
      const tip = refs.boarding.current
      const anchor = astronaut.boardingAnchor
      const showBoarding = !!(
        tip &&
        anchor &&
        !activeDrift &&
        canBoard(player) &&
        projectBoardingTip(anchor, camera, viewport, boardingPoint)
      )
      const boardingChanged = tip && tip.hidden === showBoarding
      if (boardingChanged) tip.hidden = !showBoarding
      if (tip && showBoarding)
        tip.style.translate = `${boardingPoint.x}px ${boardingPoint.y}px`

      const nowNearId: CockpitSectionId | null = locked ? locked.id : null
      if (nowNearId !== nearId) {
        nearId = nowNearId
        refs.locked.current = locked
        handlersRef.current.onNearChange(locked)
      }

      if (
        boardingChanged ||
        now - lastHudAt >= 100 ||
        lastHudPhase !== player.phase ||
        nowNearId !== lastHudNearestId
      ) {
        lastHudAt = now
        lastHudPhase = player.phase
        lastHudNearestId = nowNearId
        const available = showBoarding ? 'suit' : 'away'
        const vehicle = player.aboard ? 'ship' : available
        const dx = player.shipPosition.x - player.position.x
        const dz = player.shipPosition.z - player.position.z
        const f = player.forward
        setHud({
          vehicle,
          shipDistance: player.aboard ? 0 : Math.round(Math.hypot(dx, dz)),
          shipBearing: player.aboard
            ? 0
            : Math.round(
                (Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz) * 180) /
                  Math.PI
              ),
          ejected: player.ejected,
          hitHull: player.hitHull,
          canLand: canLand(player),
          speed: Math.round(speed * 10) / 10,
          coords: [
            Math.round(player.position.x * 10) / 10,
            Math.round(player.position.z * 10) / 10,
          ],
          gravity: Math.round(player.lastGravity * 100) / 100,
          landed: player.phase === 'landed',
          phase: player.phase,
          nearestId: nowNearId,
          orbitAngle: quantizeAngle(planets.getOrbitAngle()),
        })
      }

      const gasInView = frustum.intersectsSphere(gasBounds)
      if (gasInView) {
        suitPosition.copy(player.position)
        if (player.ejected) suitPosition.y += ejectionLift(player.stunElapsed)
        const playerInDisk =
          (player.phase !== 'dead' && gasDensity(suitPosition) >= 0.015) ||
          (!player.aboard && gasDensity(player.shipPosition) >= 0.015)
        wakesAge += dt
        if (!wakesVisible || playerInDisk || wakesAge >= WAKE_IDLE_INTERVAL) {
          wakesAge = 0
          const wakes = rendererBundle.wakes
          wakes.clear()
          asteroids.disturbGas(wakes.disturb)
          if (player.phase !== 'dead') {
            wakes.disturb(
              suitPosition,
              player.velocity,
              player.aboard ? 2.5 : 1.15
            )
          }
          if (!player.aboard)
            wakes.disturb(player.shipPosition, player.shipVelocity, 2.5)
        }
      }
      wakesVisible = gasInView

      rendererBundle.render(dt)
      if (!renderedFlight) {
        // Model downloads and the first shader compilation aren't flight FPS.
        startedAt = performance.now()
        fpsSampleStart = startedAt
        fpsSampleFrames = 0
        notifyReady(true)
      }
      fpsSampleFrames += 1
      const sampleElapsed = now - fpsSampleStart
      if (sampleElapsed >= FPS_SAMPLE_INTERVAL_MS) {
        const elapsedSinceStart = now - startedAt
        if (
          !benchmark &&
          elapsedSinceStart > ADAPTIVE_GRACE_MS &&
          now - lastDowngradeAt > ADAPTIVE_COOLDOWN_MS
        ) {
          const avgFps = (fpsSampleFrames * 1000) / sampleElapsed
          if (avgFps < FPS_THRESHOLD) {
            const severe = avgFps < FPS_SEVERE_THRESHOLD
            const next = severe ? 'low' : nextLowerPreset(currentQuality.preset)
            if (next && currentQuality.preset !== 'low') {
              applyRuntimeQuality(QUALITY_PRESETS[next])
              lastDowngradeAt = now
            } else if (severe && currentQuality !== REDUCED_RESOLUTION) {
              applyRuntimeQuality(REDUCED_RESOLUTION)
              lastDowngradeAt = now
            }
          }
        }
        fpsSampleFrames = 0
        fpsSampleStart = now
      }

      raf = requestAnimationFrame(loop)
    }

    const scheduleFrame = () => {
      if (disposed || compilingWorld || document.hidden || raf !== 0) return
      last = performance.now()
      fpsSampleStart = last
      fpsSampleFrames = 0
      lastDowngradeAt = last
      raf = requestAnimationFrame(loop)
    }
    wakeLoop = scheduleFrame
    if (refs.wake) {
      refs.wake.current = scheduleFrame
      cleanups.push(() => {
        if (refs.wake) refs.wake.current = null
      })
    }

    const onVisibilityChange = () => {
      if (raf !== 0) {
        cancelAnimationFrame(raf)
        raf = 0
      }
      inputCtrl.reset()
      if (
        document.hidden ||
        disposed ||
        (suspendedRef.current &&
          !pendingStaticFrame &&
          startedRef.current === wasStarted &&
          (startedEpochRef?.current ?? 0) === lastStartedEpoch)
      ) {
        return
      }
      scheduleFrame()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    cleanups.push(() =>
      document.removeEventListener('visibilitychange', onVisibilityChange)
    )
    if (typeof document !== 'undefined' && document.fonts) {
      const fontTasks: Promise<unknown>[] = [document.fonts.ready]
      if (document.fonts.load) {
        fontTasks.push(document.fonts.load('700 30px "Unbounded"'))
      }
      void Promise.allSettled(fontTasks).then(() => {
        if (disposed) return
        world?.planets.updateLabels(labelsRef.current)
        if (suspendedRef.current && startedRef.current) {
          pendingStaticFrame = true
          wakeLoop?.()
        }
      })
    }

    if (!document.hidden) scheduleFrame()
  }

  void boot().catch((err) => {
    if (disposed) return
    console.error('cockpit: failed to initialize 3D renderer', err)
    handleFatalLoss()
  })

  return () => {
    disposed = true
    runCleanups()
  }
}
