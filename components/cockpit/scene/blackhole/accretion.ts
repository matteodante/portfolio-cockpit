import {
  abs,
  clamp,
  cos,
  dot,
  exp,
  float,
  fract,
  If,
  length,
  max,
  mix,
  normalize,
  sign,
  sin,
  smoothstep,
  texture3D,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import type * as THREE from 'three/webgpu'
import {
  CRITICAL_IMPACT,
  DISK_INNER,
  DISK_OUTER,
  DISK_POWER,
  DISK_SPEED,
} from '@/components/cockpit/scene/blackhole/blackhole-config'

type Scalar = THREE.Node<'float'>
type Point = THREE.Node<'vec3'>

// Source function and extinction per Schwarzschild radius. p is a sample
// on the curved ray in a frame aligned with the spin axis of the gas.
export function diskLight(
  noise: THREE.Data3DTexture,
  clock: Scalar,
  momentum: Scalar,
  detailTier: THREE.UniformNode<'int'>
) {
  const flow = texture3D(noise)
  const density = (p: Point) => flow.sample(p).level(float(0)).r
  // Hoist frame-uniform orbital phase and hot-spot direction outside the ray loop.
  const time = clock.mul(DISK_SPEED)
  const cycle = fract(time.div(10))
  const otherCycle = fract(cycle.add(0.5))
  const blend = cos(cycle.mul(2 * Math.PI))
    .mul(-0.5)
    .add(0.5)
  const turnScaleA = otherCycle.sub(0.5).mul(10)
  const turnScaleB = cycle.sub(0.5).mul(10)
  const spotDir = vec2(cos(time.mul(0.61)), sin(time.mul(0.61)))
  const veinDrift = time.mul(0.041)

  return (
    p: Point,
    step: Scalar,
    span: Scalar,
    clearance: Scalar,
    wake: Scalar
  ) => {
    const radius = max(length(p.xy), 1).toVar()
    const inverse = float(1).div(radius)
    const direction = p.xy.mul(inverse)
    const shear = float(DISK_INNER).mul(inverse).pow(1.5)
    // Advect full 3D cells, preserving their thickness as the inner flow
    // overtakes the outer rim. Overlap two turns so the shear stays bounded.
    const cellAt = (turnScale: Scalar) => {
      const turn = turnScale.mul(shear)
      const c = cos(turn)
      const s = sin(turn)
      const u = dot(p.xy, vec2(c, s))
      const v = dot(p.xy, vec2(s.negate(), c))
      return vec3(
        u.mul(0.085).add(radius.mul(0.12)),
        v.mul(0.085).sub(radius.mul(0.035)),
        p.z.mul(0.18)
      )
    }
    const cellA = cellAt(turnScaleA)
    const cellB = cellAt(turnScaleB)
    const bulkA = density(cellA).toVar()
    const bulkB = density(cellB).toVar()
    const billow = mix(bulkA, bulkB, blend).sub(0.5).toVar()

    // Uniform-branched detail octave: full 2-phase curl on high, single
    // continuous curl on mid, gradient-derived curl on low (zero warp divergence).
    const curl = float(0).toVar()
    If(detailTier.greaterThanEqual(2), () => {
      const curlA = density(
        cellA.mul(vec3(2.33, 2.8, 2.24)).add(bulkA.mul(0.28))
      )
      const curlB = density(
        cellB.mul(vec3(2.33, 2.8, 2.24)).add(bulkB.mul(0.28))
      )
      curl.assign(mix(curlA, curlB, blend).sub(0.5))
    }).ElseIf(detailTier.equal(1), () => {
      const midCurl = density(
        vec3(
          radius.mul(0.32).add(billow.mul(0.22)),
          p.z.mul(0.42),
          direction.x.mul(0.72).sub(direction.y.mul(0.52)).sub(time.mul(0.085))
        )
      )
      curl.assign(midCurl.sub(0.5))
    })

    const height = radius.mul(0.066).add(0.19)
    // Elongated veins follow orbital shear. Estimate the illuminated
    // slope and self-shadow along the inward light direction in the gas.
    const stratum = vec3(
      radius.mul(0.51).add(curl.mul(0.18)),
      p.z.mul(1.16).add(billow.mul(0.34)),
      direction.x.mul(0.46).add(direction.y.mul(0.35)).sub(veinDrift)
    )
    const vein = flow.sample(stratum).level(float(0)).toVar()
    If(detailTier.equal(0), () => {
      // Reuse already-fetched perpendicular turbulence gradients on low tier.
      curl.assign(vein.g.sub(0.5).mul(0.85).add(vein.b.sub(0.5).mul(0.55)))
    })
    const detail = smoothstep(0.15, 0.66, step.add(span.mul(1.35))).oneMinus()
    const ridge = vein.r.sub(0.5).mul(detail.mul(0.55).add(0.45))
    // Mirrored texture coordinates reverse the corresponding gradient.
    // The local density normal lights the edges of the turbulent layers.
    const parity = sign(vec3(0.5).sub(fract(stratum.mul(0.5))))
    const gradient = vein.gba.sub(0.5).mul(parity)
    const normal = gradient.div(dot(gradient, gradient).add(0.004).sqrt())
    const light = normalize(vec3(1, p.z.mul(0.57), direction.y.mul(0.32)))
    const slope = dot(normal, light).mul(detail.mul(0.38).add(0.21))
    const scattering = clamp(slope.add(billow.mul(0.41)).add(0.96), 0.25, 1.66)
    const z = p.z
      .div(height)
      .add(billow.mul(0.96))
      .add(curl.mul(0.34))
      .add(ridge.mul(0.26))
    const z2 = z.mul(z)
    // A dense inner lane, an irregular photosphere and diffuse, cool
    // plumes. No intersection with a plane is required for any of them.
    // Match the variance of a box filter over this ray segment. Conserve
    // the column density as a thin structure falls below the step size.
    const variance = span.div(height).pow(2).div(6)
    const layer = (falloff: number) => {
      const area = variance.mul(falloff).add(1)
      return exp(z2.mul(-falloff).div(area)).div(area.sqrt())
    }
    const core = layer(9.5)
    const shell = layer(1.32)
    const plume = exp(z2.mul(-0.43)).mul(
      smoothstep(-0.03, 0.21, billow.add(curl.mul(0.52)))
    )
    const thread = sin(
      radius.mul(14.5).add(curl.mul(6)).sub(billow.mul(3)).add(p.z.mul(2.3))
    )
      .mul(0.13)
      .mul(detail)
    const contrast = clamp(
      billow
        .mul(1.84)
        .add(curl.mul(1.44))
        .add(ridge.mul(1.71))
        .add(thread)
        .add(0.79),
      0.035,
      2.15
    )
    const material = contrast.mul(contrast)
    const mask = smoothstep(DISK_INNER - 0.28, DISK_INNER + 0.6, radius)
      .mul(smoothstep(DISK_OUTER * 0.6, DISK_OUTER, radius).oneMinus())
      .mul(clearance)
      .mul(max(0.02, wake.mul(1.6).add(1)))
    const extinction = core
      .mul(0.63)
      .add(shell.mul(0.27))
      .add(plume.mul(0.16))
      .mul(material.add(0.06))
      .mul(mask)
    const absorb = exp(extinction.mul(step).negate()).oneMinus()
    // Orbital beaming and gravitational redshift for circular orbits.
    const shift = max(0.01, inverse.mul(-1.5).add(1))
      .sqrt()
      .div(
        max(
          0.32,
          float(1).sub(
            momentum.mul(CRITICAL_IMPACT / Math.SQRT2).mul(inverse.pow(1.5))
          )
        )
      )
      .clamp(0.44, 1.48)
      .toVar()
    const spot = dot(direction, spotDir)
    const knot = exp(
      spot
        .sub(1)
        .mul(8)
        .sub(abs(radius.sub(4.16)).mul(2.3))
    ).mul(shell)
    const heat = inverse
      .mul(3.9)
      .pow(0.75)
      .mul(shift)
      .mul(
        core.mul(0.34).add(shell.mul(0.22)).add(contrast.mul(0.31)).add(0.26)
      )
      .add(knot.mul(0.27))
      .add(max(wake, 0).mul(0.46))
    const amber = mix(
      vec3(1, 0.014, 0.001),
      vec3(1, 0.24, 0.04),
      smoothstep(0.31, 0.85, heat)
    )
    const color = mix(amber, vec3(1, 0.91, 0.79), smoothstep(0.82, 1.63, heat))
    const intensity = core
      .mul(0.74)
      .add(shell.mul(0.46))
      .add(plume.mul(0.18))
      .mul(material.mul(0.62).add(0.36))
      .add(knot.mul(1.25))
      .mul(inverse.mul(3.86).pow(2.3))
      .mul(shift.pow(3.4))
      .mul(DISK_POWER)
    const radiance = intensity.div(intensity.mul(0.185).add(1)).mul(scattering)
    return vec4(color.mul(radiance), absorb)
  }
}
