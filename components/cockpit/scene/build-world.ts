import type { RefObject } from 'react'
import * as THREE from 'three/webgpu'
import { BlackHoleSimulation } from '@/components/cockpit/scene/blackhole/blackhole'
import { CAM_UP_LERP } from '@/components/cockpit/scene/camera/camera-constants'
import { updateFollowCamera } from '@/components/cockpit/scene/camera/follow-camera'
import { createAstronaut } from '@/components/cockpit/scene/player/astronaut'
import {
  BH_DEATH_RADIUS,
  DEATH_DURATION,
  RESPAWN_POS,
  VMAX_FLY,
} from '@/components/cockpit/scene/player/player-constants'
import { createInputController } from '@/components/cockpit/scene/player/player-input'
import {
  createPlayerState,
  lerpUpToWorld,
  projectForwardOntoUp,
  stepFlight,
  stepLanded,
  stepTransition,
  tryLand,
  tryTakeoff,
  updateNearestLocked,
} from '@/components/cockpit/scene/player/player-physics'
import { createThrusters } from '@/components/cockpit/scene/player/thrusters'
import { createAsteroids } from '@/components/cockpit/scene/three/asteroids'
import { createBackdropText } from '@/components/cockpit/scene/three/backdrop-text'
import { createExplosion } from '@/components/cockpit/scene/three/explosion'
import { createLights } from '@/components/cockpit/scene/three/lights'
import {
  SCENE_FOG_FAR,
  SCENE_FOG_NEAR,
} from '@/components/cockpit/scene/three/planet-materials'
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

    const getWidth = () => mount.clientWidth || window.innerWidth
    const getHeight = () => mount.clientHeight || window.innerHeight

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x05060a)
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

    const blackHole = new BlackHoleSimulation(
      scene,
      {},
      {
        cubemapSize: initialQuality.cubemapSize,
        bhSteps: initialQuality.bhSteps,
        cubemapEnabled: initialQuality.cubemapEnabled,
      }
    )
    cleanups.push(() => blackHole.dispose())
    blackHole.create()

    const planets = createPlanets(scene, {
      sections,
      labels: labelsRef.current,
    })
    refs.planets.current = planets
    cleanups.push(() => {
      planets.dispose()
      refs.planets.current = null
    })

    const backdropText = createBackdropText(scene, rendererBundle.renderer, {
      position: new THREE.Vector3(0, 5, -250),
      size: 5,
    })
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
      () => {
        astronautLoaded = true
        pendingStaticFrame = true
        wakeLoop?.()
      }
    )
    refs.astronaut.current = astronaut
    cleanups.push(() => {
      astronaut.dispose()
      refs.astronaut.current = null
    })

    const thrusters = createThrusters(scene, COCKPIT_ACCENT)
    refs.thrusters.current = thrusters
    cleanups.push(() => {
      thrusters.dispose()
      refs.thrusters.current = null
    })

    const asteroids = createAsteroids(scene, {
      count: 10,
      innerRadius: 12,
      outerRadius: 95,
    })
    cleanups.push(() => asteroids.dispose())

    const explosion = createExplosion(scene)
    cleanups.push(() => explosion.dispose())

    const player = createPlayerState()
    let deathElapsed = 0
    const inputCtrl = createInputController({
      onDockKey: () => {
        if (player.phase === 'dead') return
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

    const resize = () => {
      const w = getWidth()
      const h = getHeight()
      if (w === 0 || h === 0) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      rendererBundle.setSize(w, h)
      if (suspendedRef.current) {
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

    const startedAt = performance.now()
    let last = startedAt
    let nearId: CockpitSectionId | null = null
    const _bhProj = new THREE.Vector3()
    const _camForward = new THREE.Vector3()
    const _bhFromCam = new THREE.Vector3()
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
      blackHole.setCubemapEnabled(q.cubemapEnabled)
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
        const hitIdx = asteroids.checkCollision(
          player.position,
          PLAYER_COLLISION_R
        )
        const bhDeath = player.position.length() < BH_DEATH_RADIUS
        if (hitIdx !== -1 || bhDeath) {
          if (hitIdx !== -1) asteroids.hide(hitIdx)
          explosion.spawn(player.position)
          player.phase = 'dead'
          player.velocity.set(0, 0, 0)
          deathElapsed = 0
        }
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
        player.position.set(RESPAWN_POS[0], RESPAWN_POS[1], RESPAWN_POS[2])
        player.velocity.set(0, 0, 0)
        player.up.set(0, 1, 0)
        player.forward.set(0, 0, 1)
        player.phase = 'flying'
        asteroids.reset()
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

    const loop = (now: number) => {
      raf = 0
      if (disposed) return
      const isStarted = startedRef.current
      let forceSingleRender = pendingStaticFrame
      pendingStaticFrame = false
      if (isStarted !== wasStarted) {
        syncTouchAction(isStarted)
        if (!isStarted) {
          inputCtrl.reset()
          player.position.set(RESPAWN_POS[0], RESPAWN_POS[1], RESPAWN_POS[2])
          player.velocity.set(0, 0, 0)
          player.up.set(0, 1, 0)
          player.forward.set(0, 0, 1)
          player.phase = 'flying'
          player.lastGravity = 0
          deathElapsed = 0
          asteroids.reset()
          thrusters.update(1, {
            flying: false,
            speed: 0,
            position: player.position,
            forward: player.forward,
            up: player.up,
          })
          explosion.update(2)
          astronaut.setTransform(player.position, player.forward, player.up)
          setIntroCamera()
          camera.updateMatrixWorld()
          rendererBundle.setGodRays(0, 0, false)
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
          if (!isStarted) {
            astronaut.setTransform(player.position, player.forward, player.up)
            setIntroCamera()
            camera.updateMatrixWorld()
            rendererBundle.setGodRays(0, 0, false)
          }
          rendererBundle.render()
          frameRendered = true
          notifyReady()
        }
        return
      }
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now

      planets.update(dt)
      asteroids.update(dt)
      explosion.update(dt)
      backdropText.update(dt)

      const { nearest, locked } = updateNearestLocked(player, planets.planets)

      if (startedRef.current) stepGameplay(dt, nearest)

      astronaut.setTransform(player.position, player.forward, player.up)
      const speed = player.velocity.length()
      astronaut.update(dt, { phase: player.phase, speed, maxSpeed: VMAX_FLY })
      thrusters.update(dt, {
        flying: player.phase === 'flying',
        speed,
        position: player.position,
        forward: player.forward,
        up: player.up,
      })
      const glowPulse = 0.5 + Math.sin(now * 0.00125) * 0.5
      lights.setDiskGlow(glowPulse)

      if (startedRef.current) {
        updateFollowCamera({
          camera,
          position: player.position,
          forward: player.forward,
          up: player.up,
          phase: player.phase,
          dt,
        })
      } else {
        setIntroCamera()
      }

      camera.updateMatrixWorld()
      camera.getWorldDirection(_camForward)
      blackHole.update(dt)
      _bhFromCam.set(0, 0, 0).sub(camera.position)
      const bhInFront = _camForward.dot(_bhFromCam) > 0
      _bhProj.set(0, 0, 0).project(camera)
      rendererBundle.setGodRays(_bhProj.x, _bhProj.y, bhInFront)

      if (currentQuality.cubemapEnabled && startedRef.current && bhInFront) {
        blackHole.updateCubemap(rendererBundle.renderer)
      }

      const nowNearId: CockpitSectionId | null = locked ? locked.id : null
      if (nowNearId !== nearId) {
        nearId = nowNearId
        refs.locked.current = locked
        handlersRef.current.onNearChange(locked)
      }

      if (
        now - lastHudAt >= 100 ||
        lastHudPhase !== player.phase ||
        nowNearId !== lastHudNearestId
      ) {
        lastHudAt = now
        lastHudPhase = player.phase
        lastHudNearestId = nowNearId
        setHud({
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

      rendererBundle.render()
      frameRendered = true
      notifyReady()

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
