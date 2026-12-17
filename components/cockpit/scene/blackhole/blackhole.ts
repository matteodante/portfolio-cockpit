import { uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { BLACK_HOLE_DEFAULTS, type BlackHoleConfig } from './blackhole-config'
import {
  type BlackHoleUniformNodes,
  createBlackHoleMaterial,
} from './blackhole-shader'

type BlackHoleOptions = {
  cubemapSize?: number
  bhSteps?: number
  cubemapEnabled?: boolean
}

export type { BlackHoleConfig } from './blackhole-config'

export class BlackHoleSimulation {
  readonly config: Required<BlackHoleConfig>
  readonly uniforms: BlackHoleUniformNodes
  readonly sceneCubeTarget: THREE.CubeRenderTarget
  readonly cubeCamera: THREE.CubeCamera
  mesh: THREE.Mesh | null = null
  private readonly scene: THREE.Scene
  private readonly bhSteps: number

  constructor(
    scene: THREE.Scene,
    config: BlackHoleConfig = {},
    options: BlackHoleOptions = {}
  ) {
    this.scene = scene
    this.config = { ...BLACK_HOLE_DEFAULTS, ...config }
    this.bhSteps = options.bhSteps ?? 64

    const cubemapSize = options.cubemapSize ?? 128
    this.sceneCubeTarget = new THREE.CubeRenderTarget(cubemapSize, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      generateMipmaps: false,
    })
    this.cubeCamera = new THREE.CubeCamera(1, 1500, this.sceneCubeTarget)

    this.uniforms = {
      time: uniform(0),
      bhMass: uniform(this.config.blackHoleMass),
      diskInner: uniform(this.config.diskInnerRadius),
      diskOuter: uniform(this.config.diskOuterRadius),
      diskTilt: uniform(this.config.diskTiltAngle),
      diskBrightness: uniform(this.config.diskBrightness),
      diskRotSpeed: uniform(this.config.diskRotationSpeed),
      maxRayDistance: uniform(this.config.maxRayDistance),
      stepSize: uniform(this.config.stepSize),
      lensingStrength: uniform(this.config.lensingStrength),
      cubemapEnabled: uniform(options.cubemapEnabled === false ? 0 : 1),
    }
  }

  setCubemapEnabled(enabled: boolean) {
    this.uniforms.cubemapEnabled.value = enabled ? 1 : 0
  }

  create() {
    if (this.mesh) return
    const geo = new THREE.SphereGeometry(this.config.sphereRadius, 32, 32)
    const mat = createBlackHoleMaterial(
      this.uniforms,
      this.sceneCubeTarget.texture,
      this.bhSteps
    )
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -1
    this.scene.add(this.mesh)
  }

  update(dt: number) {
    this.uniforms.time.value += dt
  }

  updateParams(patch: BlackHoleConfig) {
    const map: Partial<
      Record<keyof BlackHoleConfig, keyof BlackHoleUniformNodes>
    > = {
      blackHoleMass: 'bhMass',
      diskInnerRadius: 'diskInner',
      diskOuterRadius: 'diskOuter',
      diskBrightness: 'diskBrightness',
      diskRotationSpeed: 'diskRotSpeed',
      diskTiltAngle: 'diskTilt',
      maxRayDistance: 'maxRayDistance',
      stepSize: 'stepSize',
      lensingStrength: 'lensingStrength',
    }
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue
      const uKey = map[key as keyof BlackHoleConfig]
      if (!uKey) continue
      this.uniforms[uKey].value = value
      ;(this.config as Record<string, number>)[key] = value
    }
  }

  updateCubemap(renderer: THREE.WebGPURenderer) {
    if (!this.mesh) {
      this.cubeCamera.update(renderer, this.scene)
      return
    }
    const wasVisible = this.mesh.visible
    this.mesh.visible = false
    this.cubeCamera.update(renderer, this.scene)
    this.mesh.visible = wasVisible
  }

  dispose() {
    this.sceneCubeTarget.dispose()
    if (!this.mesh) return
    this.scene.remove(this.mesh)
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
    this.mesh = null
  }
}
