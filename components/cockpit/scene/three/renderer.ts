import { pass } from 'three/tsl'
import * as THREE from 'three/webgpu'
import {
  createBlackHole,
  createStarField,
} from '@/components/cockpit/scene/blackhole/blackhole'
import { resolvePixelRatio, type SceneQuality } from '@/lib/utils/scene-quality'

export type RendererBackendKind = 'webgpu' | 'webgl'

export type RendererWakes = Pick<
  ReturnType<typeof createBlackHole>['wakes'],
  'clear' | 'disturb'
>

export type RendererBundle = {
  renderer: THREE.WebGPURenderer
  wakes: RendererWakes
  stars: THREE.Texture
  backend: RendererBackendKind
  /** Build Gargantua and the HDR RenderPipeline if deferred for home standby. */
  ensureWorld(): void
  /** Precompile scenePass pipelines in parallel once before the first flight frame. */
  compileWorld?(): Promise<void>
  setQuality(quality: SceneQuality, width: number, height: number): void
  setSize(width: number, height: number): void
  render(dt?: number): void
  dispose(): void
}

type CreateRendererOptions = {
  mount: HTMLElement
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  initialWidth: number
  initialHeight: number
  quality: SceneQuality
  forceWebGL?: boolean
  deferWorld?: boolean
  isAborted?: () => boolean
  onDeviceLost?: () => void
}

function shouldForceWebGL(): boolean {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('backend') === 'webgl'
}

export async function createRenderer({
  mount,
  scene,
  camera,
  initialWidth,
  initialHeight,
  quality,
  forceWebGL = false,
  deferWorld = false,
  isAborted,
  onDeviceLost,
}: CreateRendererOptions): Promise<RendererBundle | null> {
  const renderer = new THREE.WebGPURenderer({
    antialias: quality.preset === 'high',
    alpha: false,
    forceWebGL: forceWebGL || shouldForceWebGL(),
  })

  const defaultOnDeviceLost = renderer.onDeviceLost.bind(renderer)
  renderer.onDeviceLost = (info) => {
    defaultOnDeviceLost(info)
    if (isAborted?.()) return
    onDeviceLost?.()
  }

  await renderer.init()
  if (isAborted?.()) {
    void renderer.dispose().catch(() => undefined)
    return null
  }

  // The recovery renderer must not poll KHR_parallel_shader_compile again.
  // Three still yields between programs, keeping the cancel button usable.
  if (forceWebGL && 'parallel' in renderer.backend) {
    renderer.backend.parallel = null
  }

  let activeQuality = quality
  let appliedDpr = -1
  let appliedWidth = -1
  let appliedHeight = -1
  const applyViewport = (
    nextQuality: SceneQuality,
    width: number,
    height: number
  ) => {
    activeQuality = nextQuality
    const nextDpr = resolvePixelRatio(
      nextQuality,
      width,
      height,
      window.devicePixelRatio
    )
    if (
      nextDpr === appliedDpr &&
      width === appliedWidth &&
      height === appliedHeight
    ) {
      return
    }
    if (nextDpr !== appliedDpr) {
      renderer.setPixelRatio(nextDpr)
      appliedDpr = nextDpr
    }
    renderer.setSize(width, height)
    appliedWidth = width
    appliedHeight = height
  }

  applyViewport(quality, initialWidth, initialHeight)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.domElement.style.touchAction = deferWorld ? 'pan-y' : 'none'
  mount.appendChild(renderer.domElement)

  renderer.setClearColor(0x000000, 0)
  const stars = createStarField(quality.preset === 'low' ? 1024 : 1536)
  let scenePass: ReturnType<typeof pass> | null = null
  let hole: ReturnType<typeof createBlackHole> | null = null
  let pipeline: THREE.RenderPipeline | null = null
  let compilePromise: Promise<void> | null = null
  let disposed = false

  // One HDR view and one depth buffer. All deflection, occlusion and gas
  // emission happen on the scene geometry before the final tone mapping.
  // Deferred during homepage standby so visitors who do not launch flight
  // skip turbulence, orbit-table generation and offscreen HDR buffers.
  const ensureWorld = () => {
    if (hole || disposed) return
    scenePass = pass(scene, camera)
    hole = createBlackHole(
      scene,
      camera,
      activeQuality.gasSamples,
      stars,
      activeQuality.gasDetail
    )
    pipeline = new THREE.RenderPipeline(renderer)
    pipeline.outputNode = scenePass.getTextureNode()
  }
  if (!deferWorld) ensureWorld()

  const compileWorld = (): Promise<void> => {
    ensureWorld()
    if (!scenePass || disposed) return Promise.resolve()
    if (compilePromise) return compilePromise
    // Mirror PassNode.setup() target types so compileAsync cache keys match
    // the exact HDR/depth formats used by pipeline.render() on WebGPU & WebGL2.
    scenePass.renderTarget.texture.type = renderer.getOutputBufferType()
    if (
      renderer.reversedDepthBuffer === true &&
      scenePass.renderTarget.depthTexture !== null
    ) {
      scenePass.renderTarget.depthTexture.type = THREE.FloatType
    }
    compilePromise = scenePass.compileAsync(renderer).finally(() => {
      compilePromise = null
    })
    return compilePromise
  }

  const releaseResources = () => {
    hole?.dispose()
    scenePass?.dispose()
    pipeline?.dispose()
    stars.dispose()
    void renderer.dispose().catch(() => undefined)
  }

  const wakes: RendererWakes = {
    clear() {
      hole?.wakes.clear()
    },
    disturb(position, velocity, radius) {
      hole?.wakes.disturb(position, velocity, radius)
    },
  }
  const backend: RendererBackendKind = (
    renderer.backend as { isWebGPUBackend?: boolean }
  ).isWebGPUBackend
    ? 'webgpu'
    : 'webgl'

  return {
    renderer,
    stars,
    wakes,
    backend,
    ensureWorld,
    compileWorld,
    setQuality(nextQuality, width, height) {
      applyViewport(nextQuality, width, height)
      hole?.setQuality(nextQuality.gasSamples, nextQuality.gasDetail)
    },
    setSize(width, height) {
      applyViewport(activeQuality, width, height)
    },
    render(dt = 0) {
      if (disposed) return
      ensureWorld()
      hole?.update(dt)
      pipeline?.render()
    },
    dispose() {
      if (disposed) return
      disposed = true
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement)
      }
      if (compilePromise) {
        void compilePromise.then(releaseResources, releaseResources)
      } else {
        releaseResources()
      }
    },
  }
}
