import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { convertToTexture, pass } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { createGodRaysEffect } from '@/components/cockpit/scene/three/god-rays'
import type { SceneQuality } from '@/lib/utils/scene-quality'

const BLOOM_STRENGTH = 0.48
const BLOOM_RADIUS = 0.42
const BLOOM_THRESHOLD = 0.72

export type RendererBackendKind = 'webgpu' | 'webgl'

export type RendererBundle = {
  renderer: THREE.WebGPURenderer
  pipeline: THREE.RenderPipeline
  backend: RendererBackendKind
  setQuality(quality: SceneQuality, width: number, height: number): void
  setGodRays(ndcX: number, ndcY: number, inFront: boolean): void
  setSize(width: number, height: number): void
  render(): void
  dispose(): void
}

type CreateRendererOptions = {
  mount: HTMLElement
  scene: THREE.Scene
  camera: THREE.Camera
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
    antialias: true,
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

  const pixelRatio = Math.min(window.devicePixelRatio, quality.dprMax)
  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(initialWidth, initialHeight)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.domElement.style.touchAction = 'none'
  mount.appendChild(renderer.domElement)

  const scenePass = pass(scene, camera)
  const sceneColor = scenePass.getTextureNode('output')

  let bloomNode: ReturnType<typeof bloom> | null = null
  let bloomedColor: THREE.Node<'vec4'> | null = null
  let bloomedTexture: ReturnType<typeof convertToTexture> | null = null
  let godRaysOnBloomed: ReturnType<typeof createGodRaysEffect> | null = null
  let godRaysOnScene: ReturnType<typeof createGodRaysEffect> | null = null

  const ensureBloom = () => {
    if (!bloomNode) {
      bloomNode = bloom(
        sceneColor,
        BLOOM_STRENGTH,
        BLOOM_RADIUS,
        BLOOM_THRESHOLD
      )
      bloomedColor = sceneColor.add(bloomNode)
    }
    return bloomedColor as THREE.Node<'vec4'>
  }

  const ensureBloomedGodRays = () => {
    const colorNode = ensureBloom()
    if (!bloomedTexture) {
      bloomedTexture = convertToTexture(colorNode, null, null, {
        type: THREE.HalfFloatType,
        resolutionScale: 0.5,
        autoUpdate: false,
      })
    }
    if (!godRaysOnBloomed) {
      godRaysOnBloomed = createGodRaysEffect(colorNode, bloomedTexture)
    }
    return godRaysOnBloomed
  }

  const pipeline = new THREE.RenderPipeline(renderer)

  let activeBloom = !quality.bloomEnabled
  let activeGodRays = !quality.godRaysEnabled
  let lastInFront = false

  const syncBloomedTextureAutoUpdate = () => {
    if (bloomedTexture) {
      bloomedTexture.autoUpdate = activeBloom && activeGodRays && lastInFront
    }
  }

  const applyPostGraph = (bloomOn: boolean, raysOn: boolean) => {
    if (bloomOn === activeBloom && raysOn === activeGodRays) return
    activeBloom = bloomOn
    activeGodRays = raysOn
    godRaysOnBloomed?.controls.setEnabled(bloomOn && raysOn)
    godRaysOnScene?.controls.setEnabled(!bloomOn && raysOn)
    if (bloomOn && raysOn) {
      const rays = ensureBloomedGodRays()
      rays.controls.setEnabled(true)
      pipeline.outputNode = rays.outputNode
    } else if (bloomOn) {
      pipeline.outputNode = ensureBloom()
    } else if (raysOn) {
      godRaysOnScene ??= createGodRaysEffect(sceneColor, sceneColor)
      godRaysOnScene.controls.setEnabled(true)
      pipeline.outputNode = godRaysOnScene.outputNode
    } else {
      pipeline.outputNode = sceneColor
    }
    syncBloomedTextureAutoUpdate()
    pipeline.needsUpdate = true
  }

  applyPostGraph(quality.bloomEnabled, quality.godRaysEnabled)

  const backend: RendererBackendKind = (
    renderer.backend as { isWebGPUBackend?: boolean }
  ).isWebGPUBackend
    ? 'webgpu'
    : 'webgl'

  return {
    renderer,
    pipeline,
    backend,
    setQuality(nextQuality, width, height) {
      const nextDpr = Math.min(window.devicePixelRatio, nextQuality.dprMax)
      renderer.setPixelRatio(nextDpr)
      renderer.setSize(width, height)
      applyPostGraph(nextQuality.bloomEnabled, nextQuality.godRaysEnabled)
    },
    setGodRays(ndcX, ndcY, inFront) {
      lastInFront = inFront
      syncBloomedTextureAutoUpdate()
      if (activeBloom && activeGodRays && godRaysOnBloomed) {
        godRaysOnBloomed.controls.setLightNdc(ndcX, ndcY, inFront)
      } else if (activeGodRays && godRaysOnScene) {
        godRaysOnScene.controls.setLightNdc(ndcX, ndcY, inFront)
      }
    },
    setSize(width, height) {
      renderer.setSize(width, height)
    },
    render() {
      pipeline.render()
    },
    dispose() {
      godRaysOnBloomed?.raysTexture.dispose()
      godRaysOnScene?.raysTexture.dispose()
      bloomedTexture?.dispose()
      bloomNode?.dispose()
      scenePass.dispose()
      pipeline.dispose()
      void renderer.dispose().catch(() => undefined)
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement)
      }
    },
  }
}
