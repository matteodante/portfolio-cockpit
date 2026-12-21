import {
  abs,
  acos,
  asin,
  atan,
  Break,
  cameraFar,
  cameraNear,
  cameraPosition,
  clamp,
  cos,
  cross,
  dot,
  exp,
  Fn,
  float,
  fwidth,
  If,
  int,
  Loop,
  length,
  max,
  mix,
  normalize,
  perspectiveDepthToViewZ,
  positionView,
  positionWorld,
  sign,
  sin,
  smoothstep,
  texture,
  texture3D,
  vec2,
  vec3,
  vec4,
  viewportDepthTexture,
} from 'three/tsl'
import type * as THREE from 'three/webgpu'
import { diskLight } from '@/components/cockpit/scene/blackhole/accretion'
import {
  CRITICAL_IMPACT,
  DISK_AXIS,
  DISK_INNER,
  DISK_OUTER,
  HORIZON,
  LENS_OUTER,
  SHADOW_RADIUS,
} from '@/components/cockpit/scene/blackhole/blackhole-config'
import { WAKE_EXTENT } from '@/components/cockpit/scene/blackhole/flow'
import {
  ANGLE_LIMIT,
  ANGLE_STEPS,
  IMPACT_STEPS,
} from '@/components/cockpit/scene/blackhole/orbits'

type Scalar = THREE.Node<'float'>

// The sky and the emitting volume use the same world-space light paths.
function geodesic(orbits: THREE.DataTexture) {
  const origin = cameraPosition
  const ray = normalize(positionWorld.sub(origin))
  const paths = texture(orbits)
  const distance = max(length(origin), 0.001)
  const direction = origin.negate().div(distance)
  const facing = dot(ray, direction)
  const side = ray.sub(direction.mul(facing))
  const transverse = side.div(max(length(side), 0.00001))
  const observer = float(HORIZON).div(max(distance, HORIZON * 1.52))
  // b = D sin(α) / sqrt(1 - Rs/D), in units of the critical impact.
  const scale = distance.div(observer.oneMinus().sqrt().mul(SHADOW_RADIUS))
  const r = max(length(side).mul(scale), 0.0001)
  const offset = r.sub(1)
  const q = sign(offset).mul(abs(offset).sqrt())
  const column = q.add(1).mul(IMPACT_STEPS).add(0.5).div(orbits.image.width)
  const lookup = (t: Scalar) =>
    paths
      .sample(
        vec2(column, t.mul(ANGLE_STEPS).add(0.5).div(orbits.image.height))
      )
      .level(float(0))
  const cosine = r
    .greaterThan(1)
    .select(
      abs(facing),
      observer.mul(-1.5).add(1).mul(observer.mul(3).add(1).sqrt())
    )
  const phase = lookup(acos(clamp(cosine, 0, 1)).mul(2 / Math.PI)).g
  const radial = (phi: Scalar) =>
    transverse.mul(sin(phi)).sub(direction.mul(cos(phi)))
  return {
    ray,
    direction,
    distance,
    facing,
    transverse,
    r,
    phase,
    radial,
    lookup,
  }
}

// The angle at infinity is twice the turning angle less the angle already
// travelled. This samples the celestial sphere in *any* direction, including
// rays that went around the back of the hole or left the camera frustum.
export function escapingDirection(orbits: THREE.DataTexture) {
  const { ray, phase, r, facing, lookup, radial } = geodesic(orbits)
  const turn = lookup(float(1)).g
  const exact = mix(
    phase,
    turn.mul(2).sub(phase),
    smoothstep(-0.035, 0.035, facing)
  )
  // Match onto the weak field beyond the tabulated orbits. Truncating
  // deflection at the volume boundary would leave a ring in the stars.
  const sine = max(length(cross(ray, normalize(cameraPosition))), 0.0001)
  const weak = atan(sine, facing.negate()).add(
    facing
      .add(1)
      .mul(HORIZON)
      .div(max(length(cameraPosition).mul(sine), 0.001))
      .mul(float(0.53).div(max(r, 1)).add(1))
  )
  const angle = mix(exact, weak, smoothstep(3.5, LENS_OUTER, r))
  const captured = smoothstep(0, 0.15, facing).mul(
    smoothstep(1, 1.015, r).oneMinus()
  )
  return normalize(mix(radial(angle), ray, captured))
}

// Resolve the gas, shadow and opaque scene in one front-to-back integral.
// The color and depth belong to the same lensed geometry. A ray ends at
// the first visible surface, even when that surface lies inside the gas.
export function traceAccretion(
  orbits: THREE.DataTexture,
  volume: THREE.Data3DTexture,
  wakes: THREE.Data3DTexture,
  wakeMin: THREE.UniformNode<'vec3'>,
  wakeMax: THREE.UniformNode<'vec3'>,
  clock: Scalar,
  samples: THREE.UniformNode<'int'>,
  detailTier: THREE.UniformNode<'int'>
) {
  const viewZ = perspectiveDepthToViewZ(
    viewportDepthTexture(),
    cameraNear,
    cameraFar
  )
  const stop = viewZ.div(normalize(positionView).z)
  const axis = normalize(vec3(...DISK_AXIS))
  const tangent = normalize(cross(axis, vec3(0, 0, 1)))
  const bitangent = cross(tangent, axis)
  const { direction, distance, facing, transverse, r, phase, radial, lookup } =
    geodesic(orbits)
  const debug =
    process.env.NODE_ENV === 'development' &&
    typeof location !== 'undefined' &&
    new URLSearchParams(location.search).get('lensDebug') === '1'

  return Fn(() => {
    const px = clamp(fwidth(r), 0.001, 0.12).toVar()
    const result = vec4(0).toVar()
    const limit = stop.div(HORIZON).toVar()
    const inbound = facing.greaterThan(0)
    If(
      r
        .lessThan(LENS_OUTER)
        .and(inbound.or(distance.lessThan((DISK_OUTER + 0.36) * HORIZON))),
      () => {
        const momentum = dot(transverse, cross(direction, axis)).mul(r)
        const shade = diskLight(volume, clock, momentum, detailTier)
        const turn = lookup(float(1)).g
        const peak = lookup(turn.div(ANGLE_LIMIT)).r
        const minimum = r
          .greaterThan(1)
          .select(float(1).div(max(peak, 0.001)), 1.5)
        const chord = (radius: Scalar) =>
          max(0, radius.mul(radius).sub(minimum.mul(minimum))).sqrt()
        // s² = R² - Rmin² is regular at closest approach. Clip both sides
        // before sampling so contact with a mesh cannot drop a whole layer.
        const eye = chord(distance.div(HORIZON))
        const inner = chord(float(DISK_INNER - 0.28))
        const outer = chord(float(DISK_OUTER))
        const nearStart = eye.min(outer)
        const nearEnd = max(inner, eye.sub(limit))
        const farStart = inbound.select(inner, max(inner, eye))
        const farEnd = outer.min(inbound.select(limit.sub(eye), eye.add(limit)))
        const nearCount = inbound
          .and(nearStart.greaterThan(nearEnd))
          .select(samples, int(0))
        const farCount = inbound
          .not()
          .or(r.greaterThan(1))
          .and(farEnd.greaterThan(farStart))
          .select(samples, int(0))
        const sum = vec3(0).toVar()
        const transmission = float(1).toVar()
        const foreground = float(1).toVar()
        Loop(nearCount.add(farCount), ({ i }) => {
          // Stop once the ray carries less than 0.4% of the light.
          If(transmission.lessThan(0.004), () => {
            Break()
          })
          const far = i.greaterThanEqual(nearCount)
          const index = far.select(i.sub(nearCount), i)
          const t = float(index).add(0.5).div(float(samples))
          const x = far.select(t, t.oneMinus())
          const low = far.select(farStart, nearEnd)
          const high = far.select(farEnd, nearStart)
          const s = mix(low, high, x.mul(0.48).add(0.52).mul(x))
          const segment = high
            .sub(low)
            .div(float(samples))
            .mul(x.mul(0.96).add(0.52))
          const radius = s.mul(s).add(minimum.mul(minimum)).sqrt()
          const u = float(1).div(radius)
          const alpha = asin(
            clamp(
              u.mul(u.oneMinus().sqrt()).mul(max(r, 1)).mul(CRITICAL_IMPACT),
              0,
              1
            )
          )
          const incoming = lookup(alpha.mul(2 / Math.PI)).g
          const angle = far.select(
            inbound.select(
              turn.mul(2).sub(phase).sub(incoming),
              phase.sub(incoming)
            ),
            incoming.sub(phase)
          )
          const world = radial(angle).mul(radius)
          const height = dot(world, axis)
          If(
            abs(height)
              .lessThan(radius.mul(0.25).add(0.82))
              .and(radius.greaterThan(DISK_INNER - 0.28))
              .and(radius.lessThan(DISK_OUTER)),
            () => {
              const point = vec3(
                dot(world, tangent),
                dot(world, bitangent),
                height
              )
              const position = world.mul(HORIZON)
              const range = length(position.sub(cameraPosition))
              const angular = transverse
                .mul(cos(angle))
                .add(direction.mul(sin(angle)))
              const climb = dot(angular, axis).mul(sin(alpha))
              const drift = height.mul(u).mul(cos(alpha))
              const span = abs(
                far.select(climb.add(drift), climb.sub(drift))
              ).mul(segment)
              // Skip the 3D wake fetch outside the active disturbance AABB.
              const wake = float(0).toVar()
              If(
                position.x
                  .greaterThan(wakeMin.x)
                  .and(position.x.lessThan(wakeMax.x))
                  .and(position.y.greaterThan(wakeMin.y))
                  .and(position.y.lessThan(wakeMax.y))
                  .and(position.z.greaterThan(wakeMin.z))
                  .and(position.z.lessThan(wakeMax.z)),
                () => {
                  wake.assign(
                    texture3D(
                      wakes,
                      position.div(vec3(...WAKE_EXTENT)).add(0.5)
                    )
                      .level(float(0))
                      .r.mul(255)
                      .sub(128)
                      .div(127)
                  )
                }
              )
              const gas = shade(
                point,
                segment,
                span,
                smoothstep(1.35, 6, range),
                wake
              )
              sum.addAssign(gas.rgb.mul(transmission).mul(gas.a))
              transmission.mulAssign(gas.a.oneMinus())
              If(far.not(), () => {
                foreground.assign(transmission)
              })
            }
          )
        })
        // Preserve foreground emission while terminating all background
        // light at the shadow. A solid in front of the turning point also
        // occludes the bright limb.
        const behind = smoothstep(
          -0.15,
          0.15,
          stop.sub(distance.mul(facing))
        ).mul(smoothstep(0, 0.08, facing))
        const limb = vec3(0).toVar()
        const shadowTransmittance = float(1).toVar()
        If(behind.greaterThan(0.001), () => {
          const offset = r.sub(1)
          const width = px.mul(0.44).add(0.0038)
          const distanceToRing = abs(offset)
          const edgeHeat = clamp(momentum.mul(0.64).add(1), 0.35, 1.7)
          const rim = exp(distanceToRing.div(width).negate())
            .mul(float(0.015).div(width))
            .mul(edgeHeat)
          const outside = smoothstep(px.mul(-0.55), px.mul(0.55), offset)
          const eddies = texture3D(
            volume,
            transverse
              .mul(r.mul(0.64).add(0.32))
              .add(axis.mul(clock.mul(-0.028)))
          ).level(float(0)).r
          const corona = exp(abs(r.sub(1.43)).mul(-3.1))
            .mul(eddies.mul(eddies))
            .mul(edgeHeat)
            .mul(outside)
          const haze = exp(distanceToRing.mul(-5.4))
            .mul(0.043)
            .add(exp(distanceToRing.mul(-25)).mul(0.22))
            .mul(edgeHeat)
            .mul(outside)
          limb.assign(
            vec3(1, 0.4, 0.12)
              .mul(rim)
              .add(vec3(1, 0.18, 0.028).mul(haze))
              .add(vec3(0.22, 0.036, 0.009).mul(corona))
          )
          // Keep the far planet dark out to the broad outer arc. The
          // foreground stream and a passing ship retain their own radiance.
          const opticalDepth = exp(r.sub(1.86).mul(-5)).mul(4.4)
          shadowTransmittance.assign(
            mix(float(1), outside.mul(exp(opticalDepth.negate())), behind)
          )
        })
        const exposure = smoothstep(17, 69, distance).mul(0.64).add(0.55)
        const light = sum.add(limb.mul(behind).mul(foreground)).mul(exposure)
        const opacity = shadowTransmittance.mul(transmission).oneMinus()
        const extent = smoothstep(LENS_OUTER - 0.35, LENS_OUTER, r).oneMinus()
        if (debug)
          result.assign(
            vec4(
              foreground.oneMinus(),
              shadowTransmittance,
              foreground.sub(transmission),
              1
            )
          )
        else result.assign(vec4(light, opacity).mul(extent))
      }
    )
    return result
  })()
}
