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
let capturedPlanetLabels: Record<CockpitSectionId, string> | null = null
let planetsDisposed = 0
let backdropThrows = false

mock.module('@/components/cockpit/scene/three/renderer', () => ({
  createRenderer: (opts: {
    isAborted?: () => boolean
    onDeviceLost?: () => void
  }) => {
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
      mesh: new THREE.Mesh(),
      light: new THREE.PointLight(),
      environment: new THREE.Texture(),
      update: () => undefined,
      dispose: () => undefined,
    }
  },
}))

mock.module('@/components/cockpit/scene/player/astronaut', () => ({
  createAstronaut: () => ({
    boardingAnchor: null,
    readyToBoard: false,
    reducedMotion: false,
    update: () => undefined,
    reset: () => undefined,
    impact: () => undefined,
    dispose: () => undefined,
  }),
}))

const { buildWorld } = await import('@/components/cockpit/scene/build-world')

const flushMicrotasks = async () => {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

const makeFakeRendererBundle = () => {
  let disposed = 0
  return {
    get disposedCount() {
      return disposed
    },
    bundle: {
      renderer: {
        domElement: {
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        },
      } as unknown as THREE.WebGPURenderer,
      pipeline: {} as unknown as THREE.RenderPipeline,
      backend: 'webgpu' as const,
      wakes: { clear: () => undefined, disturb: () => undefined },
      stars: new THREE.Texture(),
      setQuality: () => undefined,
      setSize: () => undefined,
      render: () => undefined,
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
  onUnavailable: () => void
) => ({
  mount: {
    clientWidth: 1280,
    clientHeight: 720,
    dataset: {},
  } as unknown as HTMLDivElement,
  sections: [] as readonly PlanetSection[],
  labelsRef,
  startedRef: { current: false },
  suspendedRef: { current: false },
  handlersRef: {
    current: {
      onNearChange: () => undefined,
      onDockRequest: () => undefined,
      onUnavailable,
    },
  },
  refs: {
    sound: { current: null },
    boarding: { current: null },
    astronaut: { current: null },
    thrusters: { current: null },
    planets: { current: null },
    locked: { current: null },
  },
})

const savedWindow = globalThis.window
const savedDocument = globalThis.document
const savedResizeObserver = globalThis.ResizeObserver
const savedRaf = globalThis.requestAnimationFrame
const savedCancelRaf = globalThis.cancelAnimationFrame
const savedConsoleError = console.error

beforeEach(() => {
  nextRendererDeferred = createDeferred()
  capturedIsAborted = undefined
  capturedOnDeviceLost = undefined
  capturedPlanetLabels = null
  planetsDisposed = 0
  backdropThrows = false

  console.error = () => undefined
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      innerWidth: 1280,
      innerHeight: 720,
      devicePixelRatio: 1,
      location: { search: '' },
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
  globalThis.requestAnimationFrame = () => 1
  globalThis.cancelAnimationFrame = () => undefined
})

afterEach(() => {
  console.error = savedConsoleError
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
    const fake = makeFakeRendererBundle()
    const labelsRef = { current: makeLabels('en') }

    const cleanup = buildWorld(
      makeArgs(labelsRef, () => {
        unavailable += 1
      })
    )

    nextRendererDeferred?.resolve(fake.bundle)
    await flushMicrotasks()

    expect(fake.disposedCount).toBe(1)
    expect(planetsDisposed).toBe(1)
    expect(unavailable).toBe(1)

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
})
