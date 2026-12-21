import { pass } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { createBlackHole } from '@/components/cockpit/scene/blackhole/blackhole'
import { resolvePixelRatio, type SceneQuality } from '@/lib/utils/scene-quality'

export type RendererBackendKind = 'webgpu' | 'webgl'

export type RendererBundle = {
  renderer: THREE.WebGPURenderer
  pipeline: THREE.RenderPipeline
  wakes: ReturnType<typeof createBlackHole>['wakes']
  stars: THREE.Texture
  backend: RendererBackendKind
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
  isAborted,
  onDeviceLost,
}: CreateRendererOptions): Promise<RendererBundle | null> {
  const renderer = new THREE.WebGPURenderer({
    antialias: quality.preset !== 'low',
    alpha: false,
    forceWebGL: shouldForceWebGL(),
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
  renderer.domElement.style.touchAction = 'none'
  mount.appendChild(renderer.domElement)

  renderer.setClearColor(0x000000, 0)
  // One HDR view and one depth buffer. All deflection, occlusion and gas
  // emission happen on the scene geometry before the final tone mapping.
  const scenePass = pass(scene, camera)
  const hole = createBlackHole(scene, camera, quality.gasSamples)
  const pipeline = new THREE.RenderPipeline(renderer)
  pipeline.outputNode = scenePass.getTextureNode()
  const backend: RendererBackendKind = (
    renderer.backend as { isWebGPUBackend?: boolean }
  ).isWebGPUBackend
    ? 'webgpu'
    : 'webgl'

  return {
    renderer,
    pipeline,
    stars: hole.stars,
    wakes: hole.wakes,
    backend,
    setQuality(nextQuality, width, height) {
      applyViewport(nextQuality, width, height)
      hole.setSamples(nextQuality.gasSamples)
    },
    setSize(width, height) {
      applyViewport(activeQuality, width, height)
    },
    render(dt = 0) {
      hole.update(dt)
      pipeline.render()
    },
    dispose() {
      hole.dispose()
      scenePass.dispose()
      pipeline.dispose()
      void renderer.dispose().catch(() => undefined)
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement)
      }
    },
  }
}
