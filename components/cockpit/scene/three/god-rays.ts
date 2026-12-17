import {
  clamp,
  Fn,
  float,
  If,
  int,
  Loop,
  luminance,
  rtt,
  smoothstep,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

const SAMPLES = 24
const DECAY = 0.94
const DENSITY = 0.55
const WEIGHT = 0.28
const EXPOSURE = 0.022

export type GodRaysControls = {
  setLightNdc(ndcX: number, ndcY: number, inFront: boolean): void
  setEnabled(enabled: boolean): void
}

type TextureInput = ReturnType<
  ReturnType<typeof import('three/tsl').pass>['getTextureNode']
>

export function createGodRaysEffect(
  sceneColor: THREE.Node<'vec4'>,
  sourceTexture: TextureInput
) {
  const lightPos = new THREE.Vector2(0.5, 0.5)
  const lightPosUniform = uniform(lightPos)
  const visibilityUniform = uniform(0)
  const enabledUniform = uniform(1)
  let isEnabled = true
  let isInFront = false

  const raysFn = Fn(() => {
    const active = visibilityUniform.mul(enabledUniform)
    const rays = vec3(0).toVar()
    If(active.greaterThan(0.001), () => {
      const texCoord = uv().toVar()
      const delta = uv()
        .sub(lightPosUniform)
        .mul(DENSITY / SAMPLES)
      const illum = float(1).toVar()
      Loop(int(SAMPLES), () => {
        texCoord.subAssign(delta)
        // Explicit LOD 0 emits textureSampleLevel in WGSL and matches
        // non-mipmapped render targets.
        const sampleRgb = sourceTexture
          .sample(clamp(texCoord, 0, 1))
          .level(float(0)).rgb
        const brightMask = smoothstep(0.5, 1.4, luminance(sampleRgb))
        rays.addAssign(sampleRgb.mul(brightMask).mul(illum).mul(WEIGHT))
        illum.mulAssign(DECAY)
      })
    })
    return vec4(rays, 1)
  })

  const raysTexture = rtt(raysFn(), null, null, {
    type: THREE.HalfFloatType,
    resolutionScale: 0.5,
    autoUpdate: false,
  })

  const syncAutoUpdate = () => {
    raysTexture.autoUpdate = isEnabled && isInFront
  }

  const compositeFn = Fn(() => {
    const active = visibilityUniform.mul(enabledUniform)
    const base = sceneColor.rgb
    const out = base.toVar()
    If(active.greaterThan(0.001), () => {
      out.addAssign(raysTexture.rgb.mul(EXPOSURE).mul(active))
    })
    return vec4(out, 1)
  })

  const controls: GodRaysControls = {
    setLightNdc(ndcX, ndcY, inFront) {
      // QuadMesh UV in RenderPipeline has v=0 at top, v=1 at bottom.
      lightPos.set(ndcX * 0.5 + 0.5, 0.5 - ndcY * 0.5)
      isInFront = inFront
      visibilityUniform.value = inFront ? 1 : 0
      syncAutoUpdate()
    },
    setEnabled(enabled) {
      isEnabled = enabled
      enabledUniform.value = enabled ? 1 : 0
      syncAutoUpdate()
    },
  }

  return {
    outputNode: compositeFn(),
    raysTexture,
    controls,
  }
}
