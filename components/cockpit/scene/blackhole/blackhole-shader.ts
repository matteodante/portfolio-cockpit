import {
  asin,
  atan,
  Break,
  cameraFar,
  cameraNear,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  cos,
  cubeTexture,
  dot,
  Fn,
  float,
  floor,
  fract,
  If,
  int,
  Loop,
  length,
  max,
  min,
  mix,
  normalize,
  positionWorld,
  pow,
  select,
  sign,
  sin,
  smoothstep,
  sqrt,
  step,
  vec2,
  vec3,
  vec4,
  viewZToPerspectiveDepth,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

export type BlackHoleUniformNodes = {
  time: THREE.UniformNode<'float'>
  bhMass: THREE.UniformNode<'float'>
  diskInner: THREE.UniformNode<'float'>
  diskOuter: THREE.UniformNode<'float'>
  diskTilt: THREE.UniformNode<'float'>
  diskBrightness: THREE.UniformNode<'float'>
  diskRotSpeed: THREE.UniformNode<'float'>
  maxRayDistance: THREE.UniformNode<'float'>
  stepSize: THREE.UniformNode<'float'>
  lensingStrength: THREE.UniformNode<'float'>
  cubemapEnabled: THREE.UniformNode<'float'>
}

const hash21 = Fn(([p]: [THREE.Node<'vec2'>]) =>
  fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453))
)

const hash22 = Fn(([p]: [THREE.Node<'vec2'>]) =>
  vec2(
    fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)),
    fract(sin(dot(p, vec2(269.5, 183.3))).mul(43758.5453))
  )
)

const rotateX = Fn(([v, angle]: [THREE.Node<'vec3'>, THREE.Node<'float'>]) => {
  const c = cos(angle)
  const s = sin(angle)
  return vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c)))
})

const starLayer = Fn(
  ([rayDir, gridScale, sizeBase, density]: [
    THREE.Node<'vec3'>,
    THREE.Node<'float'>,
    THREE.Node<'float'>,
    THREE.Node<'float'>,
  ]) => {
    const theta = atan(rayDir.z, rayDir.x)
    const phi = asin(clamp(rayDir.y, -1, 1))
    const coord = vec2(theta, phi).mul(gridScale)
    const cell = floor(coord)
    const cellUv = fract(coord)

    const h = hash21(cell.add(gridScale))
    const starProb = step(float(1).sub(density), h)
    const starPos = hash22(cell.add(42)).mul(0.7).add(0.15)
    const d = length(cellUv.sub(starPos))

    const size = sizeBase.add(hash21(cell.add(100)).mul(sizeBase))
    const core = smoothstep(0, size, d).oneMinus()
    const glow = smoothstep(0, size.mul(3.2), d).oneMinus().mul(0.28)
    const intensity = pow(max(core.add(glow), 0), 1.7).mul(starProb)

    const temp = hash21(cell.add(200))
    const warm = vec3(1, 0.78, 0.48)
    const cool = vec3(0.56, 0.74, 1)
    return mix(cool, warm, temp).mul(intensity)
  }
)

const starField = Fn(([rayDir]: [THREE.Node<'vec3'>]) => {
  const s1 = starLayer(rayDir, float(60), float(0.02), float(0.12))
  const s2 = starLayer(rayDir, float(25), float(0.015), float(0.03)).mul(1.35)
  return s1.add(s2)
})

export function createBlackHoleMaterial(
  u: BlackHoleUniformNodes,
  sceneCube: THREE.CubeTexture,
  bhSteps: number
): THREE.MeshBasicNodeMaterial {
  const discColor = Fn(
    ([hit, dir, hr]: [
      THREE.Node<'vec3'>,
      THREE.Node<'vec3'>,
      THREE.Node<'float'>,
    ]) => {
      const nr = hr.sub(u.diskInner).div(u.diskOuter.sub(u.diskInner))
      const hot = vec3(1, 0.62, 0.22)
      const cool = vec3(0.95, 0.14, 0.01)
      const dc = mix(hot, cool, pow(max(nr, 0.0001), 0.7)).toVar()

      const edge = smoothstep(0, 0.18, nr).mul(
        smoothstep(0.82, 1, nr).oneMinus()
      )

      const ang = atan(hit.z, hit.x)
      const kep = u.time.mul(u.diskRotSpeed).div(pow(max(hr, 0.5), 1.3))
      const n1 = float(0.5).add(sin(ang.mul(5).add(kep)).mul(0.5))
      const n2 = float(0.5).add(
        sin(ang.mul(13).add(kep.mul(1.6)).add(hr.mul(0.6))).mul(0.5)
      )
      const pat = n1.mul(0.65).add(n2.mul(0.35))

      const tangent = normalize(vec2(hit.z.negate(), hit.x)).mul(
        sign(u.diskRotSpeed)
      )
      const cosTh = dot(tangent, dir.xz)
      const beta = float(0.42).mul(sqrt(u.diskInner.div(max(hr, u.diskInner))))
      const dopplerFactor = float(1).div(
        max(float(1).sub(beta.mul(cosTh)), 0.001)
      )
      const doppler = clamp(pow(dopplerFactor, 3), 0.25, 4.5)

      dc.mulAssign(doppler)

      const op = edge.mul(float(0.35).add(pat.mul(0.65)))
      return vec4(dc.mul(u.diskBrightness), op)
    }
  )

  const evaluateBlackHole = Fn(() => {
    const rayDirW = normalize(positionWorld.sub(cameraPosition))
    const pos = rotateX(cameraPosition, u.diskTilt.negate()).toVar()
    const dir = rotateX(rayDirW, u.diskTilt.negate()).toVar()

    const rs = u.bhMass.mul(2)
    const captureR = rs.mul(2.6)
    const ringOuter = captureR.mul(1.18)

    const originViewZ = min(
      cameraViewMatrix.mul(vec4(0, 0, 0, 1)).z,
      cameraNear.negate()
    )
    const originDepth = clamp(
      viewZToPerspectiveDepth(originViewZ, cameraNear, cameraFar),
      0,
      1
    )

    const tCP = dot(pos, dir).negate()
    const perpSq = dot(pos, pos).sub(tCP.mul(tCP))
    const captured = tCP
      .greaterThan(0)
      .and(perpSq.lessThan(captureR.mul(captureR)))

    const photonRing = vec3(0).toVar()
    const ringAlpha = float(0).toVar()
    If(
      captured
        .not()
        .and(tCP.greaterThan(0))
        .and(perpSq.lessThan(ringOuter.mul(ringOuter))),
      () => {
        const r = sqrt(max(perpSq, 0))
        const t = float(1).sub(smoothstep(captureR.mul(1.02), ringOuter, r))
        photonRing.assign(
          vec3(2.8, 1.5, 0.65).mul(t).mul(u.diskBrightness).mul(0.45)
        )
        ringAlpha.assign(t)
      }
    )

    const discColorRGB = vec3(0).toVar()
    const discAlpha = float(0).toVar()
    const marchRadius = max(u.diskOuter.mul(3.5), 24)
    const marchRadiusSq = marchRadius.mul(marchRadius)
    const intersectsWell = tCP
      .greaterThan(0)
      .or(dot(pos, pos).lessThan(marchRadiusSq))
      .and(perpSq.lessThan(marchRadiusSq))

    If(captured.not().and(intersectsWell), () => {
      const halfChord = sqrt(max(marchRadiusSq.sub(perpSq), 0))
      const tEnter = max(0, tCP.sub(halfChord))
      pos.addAssign(dir.mul(tEnter))

      const stepLen = marchRadius.mul(2).div(float(bhSteps)).min(u.stepSize)
      Loop(int(bhSteps), () => {
        const r = length(pos)
        If(
          r
            .lessThan(captureR)
            .or(r.greaterThan(u.maxRayDistance))
            .or(discAlpha.greaterThan(0.99)),
          () => {
            Break()
          }
        )

        const toC = pos.negate().div(max(r, 0.0001))
        const bend = rs
          .div(max(r.mul(r), 0.0001))
          .mul(stepLen)
          .mul(u.lensingStrength)
        dir.assign(normalize(dir.add(toC.mul(bend))))

        const prev = pos.toConst()
        pos.addAssign(dir.mul(stepLen))

        If(prev.y.mul(pos.y).lessThan(0), () => {
          const hitT = prev.y.negate().div(pos.y.sub(prev.y))
          const hit = prev.add(pos.sub(prev).mul(hitT))
          const hr = length(hit.xz)
          If(hr.greaterThan(u.diskInner).and(hr.lessThan(u.diskOuter)), () => {
            const d = discColor(hit, dir, hr)
            const rem = float(1).sub(discAlpha)
            discColorRGB.addAssign(d.rgb.mul(d.a).mul(rem))
            discAlpha.addAssign(rem.mul(d.a))
          })
        })
      })
    })

    const dirWorld = rotateX(dir, u.diskTilt)
    const stars = starField(dirWorld).toVar()

    const b = sqrt(max(0, perpSq))
    const lensingAnnulus = smoothstep(captureR.mul(1.03), captureR.mul(3), b)
      .oneMinus()
      .mul(step(0, tCP))
      .mul(u.cubemapEnabled)
    // Explicit LOD 0 emits textureSampleLevel in WGSL so cubemap sampling
    // stays legal across every driver and matches generateMipmaps: false.
    const sceneSample = cubeTexture(sceneCube, dirWorld, float(0)).rgb
    stars.assign(mix(stars, sceneSample, lensingAnnulus))

    const bhDir = normalize(cameraPosition.negate())
    const bhAlign = max(0, dot(rayDirW, bhDir))
    const starDim = float(1).sub(smoothstep(0.985, 1, bhAlign).mul(0.85))
    stars.mulAssign(starDim)

    const haloCore = pow(max(bhAlign, 0.0001), 55)
    const haloWide = pow(max(bhAlign, 0.0001), 22)
    const n1 = hash21(rayDirW.xy.mul(14).add(rayDirW.z))
    const n2 = hash21(rayDirW.yz.mul(22).sub(rayDirW.x))
    const cloud = mix(0.5, 1, n1.add(n2).mul(0.5))
    const nebulaWarm = vec3(1, 0.3, 0.06)
    const nebulaCool = vec3(0.14, 0.1, 0.32)
    const nebulaColor = mix(
      nebulaWarm,
      nebulaCool,
      smoothstep(0.55, 0.95, haloWide)
    )
    const nebula = nebulaColor
      .mul(haloCore.mul(0.16).add(haloWide.mul(0.022)))
      .mul(cloud)

    const shadedColor = discColorRGB
      .add(stars.add(nebula).mul(float(1).sub(discAlpha)))
      .add(photonRing)

    const bhMask = max(max(discAlpha, ringAlpha), lensingAnnulus)
    const finalColor = select(captured, vec3(0), shadedColor)
    const finalDepth = select(
      captured,
      originDepth,
      mix(1, originDepth, bhMask)
    )

    return vec4(finalColor, finalDepth)
  })

  const result = evaluateBlackHole()
  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthWrite: true,
    depthTest: true,
    fog: false,
  })
  material.colorNode = result.xyz
  material.depthNode = result.w
  return material
}
