import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'
import type { RefObject } from 'react'
import * as THREE from 'three/webgpu'
import type {
  CockpitSectionId,
  PlanetSection,
} from '@/lib/data/cockpit-sections'

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (err: unknown) => void
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (err: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

let nextRendererDeferred: Deferred<unknown> | null = null
let capturedIsAborted: (() => boolean) | undefined
let capturedOnDeviceLost: (() => void) | undefined
let capturedDeferWorld: boolean | undefined
let deadline: (() => void) | undefined
let forcedWebGL: boolean[]
let capturedPlanetLabels: Record<CockpitSectionId, string> | null = null
let planetsCreated = 0
let planetsDisposed = 0
let backdropThrows = false
let backdropEnsureThrows = false
let backdropEnsureCalls = 0
let astronautReducedMotion = false
let pilotReady = false
let shipReady = false
let capturedOnAstronautLoaded: ((hasModel: boolean) => void) | undefined
let rafCallbacks: FrameRequestCallback[] = []

mock.module('@/components/cockpit/scene/three/renderer', () => ({
  createRenderer: (opts: {
    deferWorld?: boolean
    forceWebGL?: boolean
    isAborted?: () => boolean
    onDeviceLost?: () => void
  }) => {
    forcedWebGL.push(!!opts.forceWebGL)
    capturedDeferWorld = opts.deferWorld
    capturedIsAborted = opts.isAborted
    capturedOnDeviceLost = opts.onDeviceLost
    return nextRendererDeferred?.promise
  },
}))

mock.module('@/components/cockpit/scene/three/planets', () => ({
  createPlanets: (
    _scene: THREE.Scene,
    opts: { labels: Record<CockpitSectionId, string> }
  ) => {
    planetsCreated += 1
    capturedPlanetLabels = { ...opts.labels }
    return {
      planets: [],
      update: () => undefined,
      frameLabels: () => undefined,
      getOrbitAngle: () => 0,
      updateLabels: () => undefined,
      dispose: () => {
        planetsDisposed += 1
      },
    }
  },
}))

mock.module('@/components/cockpit/scene/three/backdrop-text', () => ({
  createBackdropText: () => {
    if (backdropThrows) throw new Error('PMREM failed')
    return {
      mesh: null,
      light: new THREE.PointLight(),
      environment: new THREE.Texture(),
      ensureMesh: () => {
        backdropEnsureCalls += 1
        if (backdropEnsureThrows) throw new Error('Backdrop mesh failed')
      },
      update: () => undefined,
      dispose: () => undefined,
    }
  },
}))

mock.module('@/components/cockpit/scene/player/astronaut', () => ({
  createAstronaut: (
    _scene: THREE.Scene,
    _env: THREE.Texture,
    _library: unknown,
    _volume: THREE.Data3DTexture,
    onLoaded: (hasModel: boolean) => void
  ) => {
    capturedOnAstronautLoaded = (ok) => {
      if (pilotReady) shipReady = ok
      else pilotReady = ok
      onLoaded(ok)
    }
    return {
      boardingAnchor: undefined,
      loadShip: () => undefined,
      get pilotReady() {
        return pilotReady
      },
      get readyToBoard() {
        return pilotReady && shipReady
      },
      reducedMotion: astronautReducedMotion,
      update: () => undefined,
      reset: () => undefined,
      impact: () => undefined,
      dispose: () => undefined,
    }
  },
}))

const { buildWorld } = await import('@/components/cockpit/scene/build-world')

const flushMicrotasks = async () => {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

const makeFakeRendererBundle = (
  backend: 'webgpu' | 'webgl' = 'webgpu',
  compileDeferred?: Deferred<void>
) => {
  let disposed = 0
  let worldEnsured = 0
  let compileCalls = 0
  let standbyRenders = 0
  let gameRenders = 0
  let wakeClears = 0
  let wakeDisturbs = 0
  const qualityUpdates: string[] = []
  return {
    get disposedCount() {
      return disposed
    },
    get worldEnsuredCount() {
      return worldEnsured
    },
    get compileCount() {
      return compileCalls
    },
    get standbyRenderCount() {
      return standbyRenders
    },
    get gameRenderCount() {
      return gameRenders
    },
    get wakeClearCount() {
      return wakeClears
    },
    get wakeDisturbCount() {
      return wakeDisturbs
    },
    qualityUpdates,
    bundle: {
      renderer: {
        domElement: {
          style: {},
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        },
        render: () => {
          standbyRenders += 1
        },
      } as unknown as THREE.WebGPURenderer,
      backend,
      wakes: {
        clear: () => {
          wakeClears += 1
        },
        disturb: () => {
          wakeDisturbs += 1
        },
      },
      stars: new THREE.Texture(),
      ensureWorld: () => {
        worldEnsured += 1
      },
      ...(compileDeferred
        ? {
            compileWorld: () => {
              compileCalls += 1
              return compileDeferred.promise
            },
          }
        : {}),
      setQuality: (q: { preset: string }) => {
        qualityUpdates.push(q.preset)
      },
      setSize: () => undefined,
      render: () => {
        gameRenders += 1
      },
      dispose: () => {
        disposed += 1
      },
    },
  }
}

const makeLabels = (prefix: string): Record<CockpitSectionId, string> => ({
  about: `${prefix}-about`,
  experience: `${prefix}-exp`,
  projects: `${prefix}-proj`,
  skills: `${prefix}-skills`,
  contact: `${prefix}-contact`,
  comm: `${prefix}-comm`,
})

const makeArgs = (
  labelsRef: RefObject<Record<CockpitSectionId, string>>,
  onUnavailable: () => void,
  overrides?: {
    startedRef?: RefObject<boolean>
    startedEpochRef?: RefObject<number>
    suspendedRef?: RefObject<boolean>
    onLoading?: (stage: string) => void
    onReady?: (flight: boolean) => void
    wake?: RefObject<(() => void) | null>
  }
) => ({
  mount: {
    clientWidth: 1280,
    clientHeight: 720,
    dataset: {},
  } as unknown as HTMLDivElement,
  sections: [] as readonly PlanetSection[],
  labelsRef,
  startedRef: overrides?.startedRef ?? { current: true },
  ...(overrides?.startedEpochRef
    ? { startedEpochRef: overrides.startedEpochRef }
    : {}),
  suspendedRef: overrides?.suspendedRef ?? { current: false },
  handlersRef: {
    current: {
      onNearChange: () => undefined,
      onDockRequest: () => undefined,
      onUnavailable,
      ...(overrides?.onLoading ? { onLoading: overrides.onLoading } : {}),
      ...(overrides?.onReady ? { onReady: overrides.onReady } : {}),
    },
  },
  refs: {
    sound: { current: null },
    boarding: { current: null },
    astronaut: { current: null },
    thrusters: { current: null },
    planets: { current: null },
    locked: { current: null },
    ...(overrides?.wake ? { wake: overrides.wake } : {}),
  },
})

const savedWindow = globalThis.window
const savedNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
const savedDocument = globalThis.document
const savedResizeObserver = globalThis.ResizeObserver
const savedRaf = globalThis.requestAnimationFrame
const savedCancelRaf = globalThis.cancelAnimationFrame
const savedConsoleError = console.error

beforeEach(() => {
  nextRendererDeferred = createDeferred()
  capturedIsAborted = undefined
  capturedOnDeviceLost = undefined
  capturedDeferWorld = undefined
  deadline = undefined
  forcedWebGL = []
  capturedPlanetLabels = null
  planetsCreated = 0
  planetsDisposed = 0
  backdropThrows = false
  backdropEnsureThrows = false
  backdropEnsureCalls = 0
  astronautReducedMotion = false
  pilotReady = false
  shipReady = false
  capturedOnAstronautLoaded = undefined
  rafCallbacks = []

  console.error = () => undefined
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      innerWidth: 1280,
      innerHeight: 720,
      devicePixelRatio: 1,
      location: { search: '' },
      setTimeout: (callback: () => void) => {
        deadline = callback
        return 1
      },
      clearTimeout: () => {
        deadline = undefined
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
  })
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      hidden: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
  })
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class {
      observe() {
        return undefined
      }
      disconnect() {
        return undefined
      }
    },
  })
  globalThis.requestAnimationFrame = (cb) => {
    rafCallbacks.push(cb)
    return rafCallbacks.length
  }
  globalThis.cancelAnimationFrame = () => undefined
})

afterEach(() => {
  console.error = savedConsoleError
  if (savedNavigator) {
    Object.defineProperty(globalThis, 'navigator', savedNavigator)
  } else {
    Reflect.deleteProperty(globalThis, 'navigator')
  }
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: savedWindow,
  })
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: savedDocument,
  })
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: savedResizeObserver,
  })
  globalThis.requestAnimationFrame = savedRaf
  globalThis.cancelAnimationFrame = savedCancelRaf
})

describe('buildWorld async lifecycle', () => {
  test('unmount while renderer.init is pending aborts cleanly and disposes late bundle', async () => {
    let unavailable = 0
    const fake = makeFakeRendererBundle()
    const labelsRef = { current: makeLabels('en') }

    const cleanup = buildWorld(
      makeArgs(labelsRef, () => {
        unavailable += 1
      })
    )
    expect(capturedIsAborted?.()).toBe(false)

    cleanup()
    expect(capturedIsAborted?.()).toBe(true)
    expect(deadline).toBeUndefined()

    nextRendererDeferred?.resolve(fake.bundle)
    await flushMicrotasks()

    expect(fake.disposedCount).toBe(1)
    expect(unavailable).toBe(0)
  })

  test('renderer initialization failure notifies onUnavailable', async () => {
    let unavailable = 0
    const labelsRef = { current: makeLabels('en') }

    const cleanup = buildWorld(
      makeArgs(labelsRef, () => {
        unavailable += 1
      })
    )

    nextRendererDeferred?.reject(new Error('No GPU adapter'))
    await flushMicrotasks()

    expect(unavailable).toBe(1)
    cleanup()
  })

  test('partial boot failure disposes already-created resources and calls onUnavailable', async () => {
    let unavailable = 0
    backdropThrows = true
    const fakeEarly = makeFakeRendererBundle()
    const labelsRef = { current: makeLabels('en') }

    const cleanupEarly = buildWorld(
      makeArgs(labelsRef, () => {
        unavailable += 1
      })
    )
    nextRendererDeferred?.resolve(fakeEarly.bundle)
    await flushMicrotasks()
    expect(fakeEarly.disposedCount).toBe(1)
    expect(unavailable).toBe(1)
    cleanupEarly()

    backdropThrows = false
    backdropEnsureThrows = true
    nextRendererDeferred = createDeferred()
    const fake = makeFakeRendererBundle()

    const cleanup = buildWorld(
      makeArgs(labelsRef, () => {
        unavailable += 1
      })
    )

    nextRendererDeferred?.resolve(fake.bundle)
    await flushMicrotasks()

    expect(fake.disposedCount).toBe(1)
    expect(planetsDisposed).toBe(1)
    expect(unavailable).toBe(2)

    cleanup()
    expect(fake.disposedCount).toBe(1)
    expect(planetsDisposed).toBe(1)
  })

  test('reads latest labelsRef value when renderer resolves and handles GPU device loss', async () => {
    let unavailable = 0
    const fake = makeFakeRendererBundle()
    const labelsRef = { current: makeLabels('en') }

    const cleanup = buildWorld(
      makeArgs(labelsRef, () => {
        unavailable += 1
      })
    )

    labelsRef.current = makeLabels('it')
    nextRendererDeferred?.resolve(fake.bundle)
    await flushMicrotasks()

    expect(capturedPlanetLabels?.about).toBe('it-about')
    expect(unavailable).toBe(0)

    capturedOnDeviceLost?.()
    expect(fake.disposedCount).toBe(1)
    expect(planetsDisposed).toBe(1)
    expect(unavailable).toBe(1)

    cleanup()
    expect(fake.disposedCount).toBe(1)
  })

  test('home standby defers gameplay world until launch and keeps reduced-motion static', async () => {
    ;(document as unknown as { hidden: boolean }).hidden = false
    astronautReducedMotion = true
    let unavailable = 0
    const readyEvents: boolean[] = []
    const fake = makeFakeRendererBundle()
    const labelsRef = { current: makeLabels('en') }
    const startedRef = { current: false }
    const wake: RefObject<(() => void) | null> = { current: null }

    const cleanup = buildWorld(
      makeArgs(
        labelsRef,
        () => {
          unavailable += 1
        },
        {
          startedRef,
          onReady: (flight) => {
            readyEvents.push(flight)
          },
          wake,
        }
      )
    )

    nextRendererDeferred?.resolve(fake.bundle)
    await flushMicrotasks()

    expect(capturedDeferWorld).toBe(true)
    expect(planetsCreated).toBe(0)
    expect(fake.worldEnsuredCount).toBe(0)
    expect(backdropEnsureCalls).toBe(0)
    expect(rafCallbacks).toHaveLength(1)

    // Before the astronaut GLB finishes loading, the standby loop stops instead of spinning RAF.
    rafCallbacks.shift()?.(16)
    expect(rafCallbacks).toHaveLength(0)
    expect(fake.standbyRenderCount).toBe(0)
    expect(readyEvents).toEqual([])

    // GLB completion wakes the loop once; reduced-motion renders one static frame and stops.
    capturedOnAstronautLoaded?.(true)
    expect(rafCallbacks).toHaveLength(1)
    rafCallbacks.shift()?.(32)
    expect(fake.standbyRenderCount).toBe(1)
    expect(fake.gameRenderCount).toBe(0)
    expect(readyEvents).toEqual([false])
    expect(rafCallbacks).toHaveLength(0)
    expect(planetsCreated).toBe(0)

    // Launching gameplay lazily builds planets, Gargantua and backdrop meshes using latest labels.
    labelsRef.current = makeLabels('it')
    startedRef.current = true
    wake.current?.()
    expect(rafCallbacks).toHaveLength(1)
    rafCallbacks.shift()?.(48)

    expect(planetsCreated).toBe(1)
    expect(capturedPlanetLabels?.about).toBe('it-about')
    expect(fake.worldEnsuredCount).toBe(1)
    expect(backdropEnsureCalls).toBe(1)
    expect(fake.gameRenderCount).toBe(0)
    expect(readyEvents).toEqual([false])
    expect(rafCallbacks).toHaveLength(0)
    capturedOnAstronautLoaded?.(true)
    rafCallbacks.shift()?.(50)
    expect(readyEvents).toEqual([false, true])
    expect(fake.gameRenderCount).toBe(1)
    expect(fake.wakeClearCount).toBe(1)
    expect(unavailable).toBe(0)

    // On a 60Hz tick right after launch (player outside the disk), wakes stay throttled.
    rafCallbacks.shift()?.(64)
    expect(fake.gameRenderCount).toBe(2)
    expect(fake.wakeClearCount).toBe(1)

    // After 1/30s (34ms), asteroid wakes refresh.
    rafCallbacks.shift()?.(98)
    expect(fake.gameRenderCount).toBe(3)
    expect(fake.wakeClearCount).toBe(2)

    cleanup()
    expect(fake.disposedCount).toBe(1)
    expect(planetsDisposed).toBe(1)
  })

  test('same-frame exit and relaunch re-emits onReady(true) and suspended stops RAF cleanly', async () => {
    ;(document as unknown as { hidden: boolean }).hidden = false
    let unavailable = 0
    const readyEvents: boolean[] = []
    const fake = makeFakeRendererBundle()
    const labelsRef = { current: makeLabels('en') }
    const startedRef = { current: true }
    const startedEpochRef = { current: 0 }
    const suspendedRef = { current: false }
    const wake: RefObject<(() => void) | null> = { current: null }

    const cleanup = buildWorld(
      makeArgs(
        labelsRef,
        () => {
          unavailable += 1
        },
        {
          startedRef,
          startedEpochRef,
          suspendedRef,
          onReady: (flight) => {
            readyEvents.push(flight)
          },
          wake,
        }
      )
    )

    nextRendererDeferred?.resolve(fake.bundle)
    await flushMicrotasks()

    // Both GLBs load before first flight frame.
    capturedOnAstronautLoaded?.(true)
    capturedOnAstronautLoaded?.(true)
    rafCallbacks.shift()?.(16)
    expect(readyEvents).toEqual([true])
    expect(rafCallbacks).toHaveLength(1)

    // Simulate menu pause: loop stops scheduling RAF.
    suspendedRef.current = true
    rafCallbacks.shift()?.(32)
    expect(rafCallbacks).toHaveLength(0)

    // Simulate same-frame exit -> relaunch while paused/before RAF runs.
    suspendedRef.current = false
    startedEpochRef.current += 2
    wake.current?.()
    expect(rafCallbacks).toHaveLength(1)
    rafCallbacks.shift()?.(48)
    expect(readyEvents).toEqual([true, true])
    expect(unavailable).toBe(0)

    cleanup()
    expect(fake.disposedCount).toBe(1)
  })

  test('GLB load failure disposes scene and calls onUnavailable once', async () => {
    ;(document as unknown as { hidden: boolean }).hidden = false
    let unavailable = 0
    const fake = makeFakeRendererBundle()
    const labelsRef = { current: makeLabels('en') }

    const cleanup = buildWorld(
      makeArgs(labelsRef, () => {
        unavailable += 1
      })
    )

    nextRendererDeferred?.resolve(fake.bundle)
    await flushMicrotasks()

    capturedOnAstronautLoaded?.(false)
    expect(unavailable).toBe(1)
    expect(fake.disposedCount).toBe(1)
    expect(planetsDisposed).toBe(1)

    // A second late failure does not double-fire onUnavailable.
    capturedOnAstronautLoaded?.(false)
    expect(unavailable).toBe(1)
    cleanup()
  })

  for (const { cores, search, updates, quality } of [
    { cores: 8, search: '', updates: ['mid'], quality: 'mid' },
    { cores: 2, search: '', updates: [], quality: 'mid' },
    { cores: 2, search: '?quality=high', updates: [], quality: 'high' },
  ]) {
    test(`WebGL2 fallback on ${cores} cores with ${search || 'automatic quality'}`, async () => {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { hardwareConcurrency: cores },
      })
      window.location.search = search
      const fake = makeFakeRendererBundle('webgl')
      const args = makeArgs({ current: makeLabels('en') }, () => undefined)
      const cleanup = buildWorld(args)
      nextRendererDeferred?.resolve(fake.bundle)
      await flushMicrotasks()

      expect(fake.qualityUpdates).toEqual(updates)
      expect(args.mount.dataset.quality).toBe(quality)
      expect(args.mount.dataset.backend).toBe('webgl')
      cleanup()
    })
  }

  for (const flight of [false, true]) {
    test(`a render failure during ${flight ? 'flight' : 'standby'} releases the scene once`, async () => {
      ;(document as unknown as { hidden: boolean }).hidden = false
      const fake = makeFakeRendererBundle()
      let unavailable = 0
      const cleanup = buildWorld(
        makeArgs(
          { current: makeLabels('en') },
          () => {
            unavailable += 1
          },
          { startedRef: { current: flight } }
        )
      )
      nextRendererDeferred?.resolve(fake.bundle)
      await flushMicrotasks()
      capturedOnAstronautLoaded?.(true)
      if (flight) capturedOnAstronautLoaded?.(true)
      rafCallbacks.shift()?.(16)
      expect(flight ? fake.gameRenderCount : fake.standbyRenderCount).toBe(1)

      const renderer = flight ? fake.bundle : fake.bundle.renderer
      renderer.render = () => {
        throw new Error('device lost during draw')
      }
      rafCallbacks.shift()?.(32)
      expect(rafCallbacks).toHaveLength(0)
      expect(unavailable).toBe(1)
      capturedOnDeviceLost?.()
      cleanup()
      expect(unavailable).toBe(1)
      expect(fake.disposedCount).toBe(1)
    })
  }

  for (const stage of ['init', 'webgl', 'webgpu'] as const) {
    test(`stalled ${stage} retries once on WebGL2 and ignores late completion`, async () => {
      ;(document as unknown as { hidden: boolean }).hidden = false
      const compile = createDeferred<void>()
      const original = makeFakeRendererBundle(
        stage === 'webgl' ? 'webgl' : 'webgpu',
        compile
      )
      const pendingInit = nextRendererDeferred
      const ready: boolean[] = []
      const progress: string[] = []
      let failures = 0
      const args = makeArgs(
        { current: makeLabels('it') },
        () => {
          failures += 1
        },
        {
          onReady: (flight) => ready.push(flight),
          onLoading: (state) => progress.push(state),
        }
      )
      const cleanup = buildWorld(args)
      if (stage !== 'init') {
        pendingInit?.resolve(original.bundle)
        await flushMicrotasks()
        expect(deadline).toBeUndefined()
        capturedOnAstronautLoaded?.(true)
        capturedOnAstronautLoaded?.(true)
        rafCallbacks.shift()?.(16)
        expect(original.compileCount).toBe(1)
      }
      expect(ready).toEqual([])
      const retryCompile = createDeferred<void>()
      const retry = makeFakeRendererBundle('webgl', retryCompile)
      nextRendererDeferred = createDeferred()
      pilotReady = false
      shipReady = false
      ;(document as unknown as { hidden: boolean }).hidden = true
      deadline?.()
      expect(forcedWebGL).toEqual([false])
      ;(document as unknown as { hidden: boolean }).hidden = false
      deadline?.()
      expect(forcedWebGL).toEqual([false, true])
      nextRendererDeferred.resolve(retry.bundle)
      await flushMicrotasks()
      expect(args.mount.dataset.quality).toBe('low')
      expect(ready).toEqual([])
      capturedOnAstronautLoaded?.(true)
      rafCallbacks.shift()?.(32)
      expect(ready).toEqual([])
      capturedOnAstronautLoaded?.(true)
      rafCallbacks.shift()?.(48)
      expect(retry.compileCount).toBe(1)
      expect(deadline).toBeUndefined()
      expect(ready).toEqual([])
      retryCompile.resolve(undefined)
      await flushMicrotasks()
      rafCallbacks.shift()?.(64)
      expect(retry.gameRenderCount).toBe(1)
      expect(progress).toEqual(
        stage === 'init' ? ['recovery'] : ['models', 'shaders', 'recovery']
      )
      expect(ready).toEqual([true])
      expect(deadline).toBeUndefined()

      pendingInit?.resolve(original.bundle)
      compile.resolve(undefined)
      await flushMicrotasks()
      expect(original.disposedCount).toBe(1)
      expect(rafCallbacks).toHaveLength(1)
      expect(failures).toBe(0)
      cleanup()
      expect(retry.disposedCount).toBe(1)
    })
  }

  test('parallel precompilation runs once before first flight render without concurrent RAF and skips on re-entry', async () => {
    ;(document as unknown as { hidden: boolean }).hidden = false
    const compileDeferred = createDeferred<void>()
    const fake = makeFakeRendererBundle('webgl', compileDeferred)
    const labelsRef = { current: makeLabels('en') }
    const startedRef = { current: true }
    const startedEpochRef = { current: 0 }
    const wake: RefObject<(() => void) | null> = { current: null }
    const readyEvents: boolean[] = []
    let unavailable = 0

    const cleanup = buildWorld(
      makeArgs(
        labelsRef,
        () => {
          unavailable += 1
        },
        {
          startedRef,
          startedEpochRef,
          onReady: (flight) => {
            readyEvents.push(flight)
          },
          wake,
        }
      )
    )

    nextRendererDeferred?.resolve(fake.bundle)
    await flushMicrotasks()

    capturedOnAstronautLoaded?.(true)
    capturedOnAstronautLoaded?.(true)
    rafCallbacks.shift()?.(16)

    // Precompilation starts after both GLBs are ready; no render or RAF runs concurrently.
    expect(fake.compileCount).toBe(1)
    expect(fake.gameRenderCount).toBe(0)
    expect(readyEvents).toEqual([])
    expect(rafCallbacks).toHaveLength(0)

    // External wake calls while compiling do not schedule a concurrent frame.
    wake.current?.()
    expect(rafCallbacks).toHaveLength(0)

    compileDeferred.resolve(undefined)
    await flushMicrotasks()
    expect(deadline).toBeUndefined()
    expect(rafCallbacks).toHaveLength(1)
    expect(readyEvents).toEqual([])

    // First real flight frame draws and emits onReady(true).
    rafCallbacks.shift()?.(32)
    expect(fake.gameRenderCount).toBe(1)
    expect(readyEvents).toEqual([true])

    // Exit to standby then re-launch: precompilation is one-time and not repeated.
    startedRef.current = false
    startedEpochRef.current += 1
    rafCallbacks.shift()?.(48)
    expect(fake.standbyRenderCount).toBe(1)
    expect(readyEvents).toEqual([true, false])

    startedRef.current = true
    startedEpochRef.current += 1
    rafCallbacks.shift()?.(64)
    expect(fake.compileCount).toBe(1)
    expect(fake.gameRenderCount).toBe(2)
    expect(readyEvents).toEqual([true, false, true])
    expect(unavailable).toBe(0)

    cleanup()
    expect(fake.disposedCount).toBe(1)
  })

  test('cancelling or unmounting during precompilation avoids concurrent renders and handles compile failure', async () => {
    ;(document as unknown as { hidden: boolean }).hidden = false
    // 1. Cancel back to standby mid-compile.
    const cancelDeferred = createDeferred<void>()
    const fakeCancel = makeFakeRendererBundle('webgpu', cancelDeferred)
    const labelsRef = { current: makeLabels('en') }
    const startedRef = { current: true }
    const startedEpochRef = { current: 0 }
    const wake: RefObject<(() => void) | null> = { current: null }
    const readyEvents: boolean[] = []

    const cleanupCancel = buildWorld(
      makeArgs(labelsRef, () => undefined, {
        startedRef,
        startedEpochRef,
        onReady: (flight) => {
          readyEvents.push(flight)
        },
        wake,
      })
    )
    nextRendererDeferred?.resolve(fakeCancel.bundle)
    await flushMicrotasks()
    capturedOnAstronautLoaded?.(true)
    capturedOnAstronautLoaded?.(true)
    rafCallbacks.shift()?.(16)
    expect(fakeCancel.compileCount).toBe(1)

    // User cancels mid-compile: no standby render until compile settles.
    startedRef.current = false
    startedEpochRef.current += 1
    wake.current?.()
    expect(rafCallbacks).toHaveLength(0)
    expect(fakeCancel.standbyRenderCount).toBe(0)

    cancelDeferred.resolve(undefined)
    await flushMicrotasks()
    expect(rafCallbacks).toHaveLength(1)
    rafCallbacks.shift()?.(32)
    expect(fakeCancel.standbyRenderCount).toBe(1)
    expect(fakeCancel.gameRenderCount).toBe(0)
    expect(readyEvents).toEqual([false])
    cleanupCancel()

    // 2. Unmount mid-compile aborts cleanly.
    pilotReady = false
    shipReady = false
    rafCallbacks = []
    nextRendererDeferred = createDeferred()
    const unmountDeferred = createDeferred<void>()
    const fakeUnmount = makeFakeRendererBundle('webgl', unmountDeferred)
    let unavailable = 0
    const readyAfterUnmount: boolean[] = []

    const cleanupUnmount = buildWorld(
      makeArgs(
        labelsRef,
        () => {
          unavailable += 1
        },
        {
          onReady: (flight) => {
            readyAfterUnmount.push(flight)
          },
        }
      )
    )
    nextRendererDeferred.resolve(fakeUnmount.bundle)
    await flushMicrotasks()
    capturedOnAstronautLoaded?.(true)
    capturedOnAstronautLoaded?.(true)
    rafCallbacks.shift()?.(16)
    expect(fakeUnmount.compileCount).toBe(1)

    cleanupUnmount()
    unmountDeferred.resolve(undefined)
    await flushMicrotasks()
    expect(rafCallbacks).toHaveLength(0)
    expect(readyAfterUnmount).toEqual([])
    expect(unavailable).toBe(0)

    // 3. Compile failure disposes scene and notifies onUnavailable once.
    pilotReady = false
    shipReady = false
    rafCallbacks = []
    nextRendererDeferred = createDeferred()
    const failDeferred = createDeferred<void>()
    const fakeFail = makeFakeRendererBundle('webgl', failDeferred)

    const cleanupFail = buildWorld(
      makeArgs(labelsRef, () => {
        unavailable += 1
      })
    )
    nextRendererDeferred.resolve(fakeFail.bundle)
    await flushMicrotasks()
    capturedOnAstronautLoaded?.(true)
    capturedOnAstronautLoaded?.(true)
    rafCallbacks.shift()?.(16)

    failDeferred.reject(new Error('Shader link failed'))
    await flushMicrotasks()
    expect(unavailable).toBe(1)
    expect(fakeFail.disposedCount).toBe(1)
    cleanupFail()
  })
})
