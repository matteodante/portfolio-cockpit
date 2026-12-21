import type { RefObject } from 'react'
import * as THREE from 'three/webgpu'
import type { FlightSound } from '@/components/cockpit/scene/audio/flight-sound'
import { projectBoardingTip } from '@/components/cockpit/scene/camera/boarding-tip'
import { CAM_UP_LERP } from '@/components/cockpit/scene/camera/camera-constants'
import { updateFollowCamera } from '@/components/cockpit/scene/camera/follow-camera'
import { createOrbitCamera } from '@/components/cockpit/scene/camera/orbit-camera'
import { createAstronaut } from '@/components/cockpit/scene/player/astronaut'
import {
  createHomeDrift,
  HOME_LAYER,
} from '@/components/cockpit/scene/player/home-drift'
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
import { COCKPIT_ACCENT } from '@/lib/constants/theme'
import type {
  CockpitSectionId,
  PlanetSection,
} from '@/lib/data/cockpit-sections'
import { resetHud, setHud } from '@/lib/hooks/cockpit-store'
import {
  getInitialQuality,
  nextLowerPreset,
  QUALITY_PRESETS,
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

export type BuildWorldHandlers = {
  onNearChange: (section: PlanetSection | null) => void
  onDockRequest: (section: PlanetSection) => void
  onUnavailable: () => void
  onReady?: () => void
}

export type BuildWorldArgs = {
  home?: boolean
  mount: HTMLDivElement
  sections: readonly PlanetSection[]
  labelsRef: RefObject<Record<CockpitSectionId, string>>
  startedRef: RefObject<boolean>
  suspendedRef: RefObject<boolean>
  handlersRef: RefObject<BuildWorldHandlers>
  refs: BuildWorldRefs
}

const INTRO_FORWARD = 3.5
const INTRO_HEIGHT = 1.8
const INTRO_LOOK_OFFSET = 1

const FPS_SAMPLE_INTERVAL_MS = 1000
const FPS_THRESHOLD = 50
const ADAPTIVE_GRACE_MS = 3000
const ADAPTIVE_COOLDOWN_MS = 2000

const PLAYER_COLLISION_R = 1.6

const ORBIT_QUANT = (Math.PI / 180) * 0.5
const quantizeAngle = (a: number) => Math.round(a / ORBIT_QUANT) * ORBIT_QUANT

export function buildWorld(args: BuildWorldArgs): () => void {
  const {
    mount,
    sections,
    labelsRef,
    startedRef,
    suspendedRef,
    handlersRef,
    refs,
  } = args

  let disposed = false
  const cleanups: (() => void)[] = []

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
    const initialQuality = getInitialQuality()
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

    const rendererBundle = await createRenderer({
      mount,
      scene,
      camera,
      initialWidth: getWidth(),
      initialHeight: getHeight(),
      quality: initialQuality,
      isAborted: () => disposed,
      onDeviceLost: handleFatalLoss,
    })
    if (!rendererBundle || disposed) {
      rendererBundle?.dispose()
      return
    }
    cleanups.push(() => rendererBundle.dispose())

    const lights = createLights(scene)
    cleanups.push(() => lights.dispose())

    const volume = createPlanetNoise()
    cleanups.push(() => volume.dispose())
    const drift = args.home ? createHomeDrift() : null
    const aurora = drift
      ? createHomeAurora(scene, volume, rendererBundle.stars)
      : null
    if (aurora) cleanups.push(() => aurora.dispose())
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

    const backdropText = createBackdropText(
      scene,
      rendererBundle.renderer,
      volume
    )
    cleanups.push(() => backdropText.dispose())

    let astronautLoaded = false
    let frameRendered = false
    let readyNotified = false
    let pendingStaticFrame = false
    const notifyReady = () => {
      if (readyNotified || !astronautLoaded || !frameRendered) return
      readyNotified = true
      handlersRef.current.onReady?.()
    }
    let wakeLoop: (() => void) | null = null

    const astronaut = createAstronaut(
      scene,
      COCKPIT_ACCENT,
      backdropText.environment,
      rendererBundle.renderer.library,
      volume,
      (hasModel) => {
        if (drift && !hasModel) return handleFatalLoss()
        astronautLoaded = true
        pendingStaticFrame = true
        wakeLoop?.()
      },
      aurora?.visor
    )
    refs.astronaut.current = astronaut
    cleanups.push(() => {
      astronaut.dispose()
      refs.astronaut.current = null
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

    let player = createPlayerState(undefined, camera.aspect < 0.92)
    const previousPosition = new THREE.Vector3()
    const rockPosition = new THREE.Vector3()
    const rockVelocity = new THREE.Vector3()
    const suitPosition = new THREE.Vector3()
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
      isActive: () => startedRef.current && !suspendedRef.current,
    })
    cleanups.push(() => inputCtrl.dispose())

    let wasStarted = startedRef.current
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
        (drift && !startedRef.current && astronaut.reducedMotion)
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
    const _introPos = new THREE.Vector3()
    const _introLook = new THREE.Vector3()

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
      nearest: ReturnType<typeof updateNearestLocked>['nearest']
    ) => {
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

    const setIntroCamera = () => {
      const portrait = camera.aspect < 0.75
      _introPos
        .copy(player.position)
        .addScaledVector(
          player.forward,
          portrait ? INTRO_FORWARD + 0.65 : INTRO_FORWARD
        )
        .addScaledVector(
          player.up,
          portrait ? INTRO_HEIGHT - 0.15 : INTRO_HEIGHT
        )
      camera.position.copy(_introPos)
      camera.up.copy(player.up)
      _introLook
        .copy(player.position)
        .addScaledVector(
          player.up,
          portrait ? INTRO_LOOK_OFFSET - 0.78 : INTRO_LOOK_OFFSET
        )
      camera.lookAt(_introLook)
    }

    const renderStandby = (dt: number) => {
      if (!(drift && aurora && astronautLoaded)) return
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
      frameRendered = true
      notifyReady()
    }

    const loop = (now: number) => {
      raf = 0
      if (disposed) return
      const isStarted = startedRef.current
      let forceSingleRender = pendingStaticFrame
      pendingStaticFrame = false
      if (isStarted !== wasStarted) {
        syncTouchAction(isStarted)
        // Standby and shader compilation must not lower flight quality.
        startedAt = now
        fpsSampleStart = now
        fpsSampleFrames = 0
        if (!isStarted) {
          inputCtrl.reset()
          player = createPlayerState(undefined, camera.aspect < 0.92)
          orbit.restore(camera)
          orbit.reset()
          astronaut.reset()
          deathElapsed = 0
          snapCamera = true
          thrusters.update(1, {
            flying: false,
            speed: 0,
            position: player.position,
            forward: player.forward,
            up: player.up,
          })
          explosion.update(2)

          if (nearId !== null) {
            nearId = null
            refs.locked.current = null
            handlersRef.current.onNearChange(null)
          }
          resetHud()
          forceSingleRender = true
        }
        wasStarted = isStarted
      }
      if (suspendedRef.current) {
        inputCtrl.reset()
        if (forceSingleRender) {
          if (!isStarted && drift) {
            renderStandby(0)
            return
          }
          if (!isStarted) {
            astronaut.update(0, player, false)
            setIntroCamera()
            camera.updateMatrixWorld()
          }
          rendererBundle.render()
          frameRendered = true
          notifyReady()
        }
        return
      }
      const dt = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.05)
      last = now

      // GLB completion wakes the loop. A still poster only needs a new
      // frame after resize or a change to the launch state.
      if (drift && !astronautLoaded) return
      if (drift && !isStarted) {
        renderStandby(astronaut.reducedMotion ? 0 : dt)
        if (!astronaut.reducedMotion) raf = requestAnimationFrame(loop)
        return
      }

      planets.update(dt)
      if (isStarted) updateParkedShip(player, planets.planets, dt)
      asteroids.update(dt)
      explosion.update(dt)
      backdropText.update(dt, camera.aspect)

      const { nearest, locked } = updateNearestLocked(player, planets.planets)

      previousPosition.copy(player.position)
      if (isStarted) {
        stepGameplay(dt, nearest)
        refs.sound.current?.frame(player, inputCtrl.input, rockPosition)
      }

      const speed = player.velocity.length()
      const drive = isStarted ? driveAxis(inputCtrl.input) : 0
      const steer = isStarted ? turnAxis(inputCtrl.input) : 0
      thrusters.update(dt, {
        flying: player.phase === 'flying' && !player.aboard && drive > 0,
        speed,
        position: player.position,
        forward: player.forward,
        up: player.up,
      })
      const glowPulse = 0.5 + Math.sin(now * 0.00125) * 0.5

      if (startedRef.current) {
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
      } else {
        setIntroCamera()
      }

      camera.updateMatrixWorld()
      if (drift && drift.weight > 0 && aurora) {
        const skip =
          astronaut.reducedMotion ||
          drive !== 0 ||
          steer !== 0 ||
          player.aboard ||
          orbit.active
        drift.update(camera, viewport.x, viewport.y, dt, true, skip)
        aurora.update(drift.time, viewport.x, viewport.y, drift.weight)
      }
      planets.frameLabels(camera)
      const activeDrift = drift?.weight ? drift : undefined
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
        astronaut.readyToBoard &&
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
          vehicle: astronaut.readyToBoard ? vehicle : null,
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

      const wakes = rendererBundle.wakes
      wakes.clear()
      asteroids.disturbGas(wakes.disturb)
      if (player.phase !== 'dead') {
        suitPosition.copy(player.position)
        if (player.ejected) suitPosition.y += ejectionLift(player.stunElapsed)
        wakes.disturb(suitPosition, player.velocity, player.aboard ? 2.5 : 1.15)
      }
      if (!player.aboard && astronaut.readyToBoard)
        wakes.disturb(player.shipPosition, player.shipVelocity, 2.5)

      rendererBundle.render(dt)
      frameRendered = true
      notifyReady()

      if (!isStarted) {
        raf = requestAnimationFrame(loop)
        return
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
            const next = nextLowerPreset(currentQuality.preset)
            if (next) {
              applyRuntimeQuality(QUALITY_PRESETS[next])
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
      if (disposed || document.hidden || raf !== 0) return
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
          startedRef.current === wasStarted)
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
        planets.updateLabels(labelsRef.current)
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
