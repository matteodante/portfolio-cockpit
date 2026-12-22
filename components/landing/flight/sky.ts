import * as THREE from 'three'

const NOISE = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * vec3(.1031, .11369, .13787));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float v = 0., a = .5;
    for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; }
    return v;
  }
`
const PASS = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`

/** Dust lanes are expensive noise: draw them once, then sample a texture. */
export function bakeSky(renderer: THREE.WebGLRenderer) {
  const target = new THREE.WebGLRenderTarget(1536, 768, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  })
  target.texture.mapping = THREE.EquirectangularReflectionMapping
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    vertexShader: PASS,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      ${NOISE}
      void main() {
        float a = (vUv.x - .5) * 6.2831853, e = (vUv.y - .5) * 3.1415927;
        vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a));
        // One thin lane of warm dust, and the aurora's teal on the far side.
        float lane = d.y * .86 + d.x * .5 + .22;
        vec3 q = d * 2.1;
        float warp = fbm(q + 3.);
        float dust = fbm(q * 1.5 + warp * 2.4);
        float band = exp(-lane * lane * 15.) * smoothstep(.4, .86, dust);
        float dark = smoothstep(.36, .62, fbm(q * 2.7 + 11.));
        vec3 color = vec3(.0025, .0032, .0062);
        color += vec3(.2, .05, .014) * band * (1. - .9 * dark);
        color += vec3(.9, .38, .12) * pow(band, 3.) * .4 * (1. - dark);
        float cool = exp(-pow(d.y * .8 - d.x * .6 - .5, 2.) * 9.);
        color += vec3(.008, .14, .15) * cool * smoothstep(.34, .8, fbm(q * 1.2 + 31.));
        gl_FragColor = vec4(color, 1.);
      }
    `,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const scene = new THREE.Scene().add(quad)
  renderer.setRenderTarget(target)
  renderer.render(scene, new THREE.Camera())
  renderer.setRenderTarget(null)
  quad.geometry.dispose()
  material.dispose()
  return target
}

/** Studio softboxes: the toy gloss of the suit comes from what it reflects. */
export function bakeStudio(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene()
  room.background = new THREE.Color(0x090a10)
  const panel = (
    color: number,
    power: number,
    size: readonly [number, number],
    at: readonly [number, number, number]
  ) => {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
    material.color.set(color).multiplyScalar(power)
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), material)
    mesh.position.set(...at)
    mesh.lookAt(0, 0, 0)
    room.add(mesh)
    return mesh
  }
  const panels = [
    panel(0xffead2, 9, [5, 3], [4, 6, 5]),
    panel(0xffb37a, 5, [1.2, 7], [8, 1, -2]),
    panel(0x7fb4ff, 5, [1.6, 7], [-8, 2, -3]),
    panel(0xffffff, 1.4, [7, 2], [-3, 3, 8]),
    panel(0xff6b35, 1.1, [9, 4], [0, -7, 1]),
  ]
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromScene(room, 0.035)
  generator.dispose()
  for (const mesh of panels) {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
  return target
}

const SPAN = new THREE.Vector3(70, 46, 90)

/** Stars are short lines: points at rest, streaks while the ship accelerates. */
export function createStars(count: number) {
  const positions = new Float32Array(count * 6)
  const ends = new Float32Array(count * 2)
  const sizes = new Float32Array(count * 2)
  let seed = 77
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < count; i++) {
    const point = [random() * SPAN.x, random() * SPAN.y, random() * SPAN.z]
    positions.set([...point, ...point], i * 6)
    ends.set([0, 1], i * 2)
    const light = 0.25 + random() ** 3 * 0.75
    sizes.set([light, light], i * 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('tail', new THREE.BufferAttribute(ends, 1))
  geometry.setAttribute('light', new THREE.BufferAttribute(sizes, 1))
  const uniforms = {
    eye: { value: new THREE.Vector3() },
    streak: { value: new THREE.Vector3(0, 0, 0.05) },
    span: { value: SPAN },
    gain: { value: 1 },
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float tail, light;
      uniform vec3 eye, streak, span;
      varying float vLight;
      void main() {
        // The same box of stars always surrounds the camera.
        vec3 offset = mod(position - eye, span) - .5 * span;
        float far = length(offset / (.5 * span));
        vLight = light * (1. - smoothstep(.55, 1., far)) * (1. - tail * .85);
        vLight *= smoothstep(1.5, 5., length(offset));
        gl_Position = projectionMatrix * viewMatrix *
          vec4(eye + offset + streak * tail, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float gain;
      varying float vLight;
      void main() { gl_FragColor = vec4(vec3(1., .93, .84) * vLight * gain, 1.); }
    `,
  })
  const lines = new THREE.LineSegments(geometry, material)
  lines.frustumCulled = false
  return { lines, uniforms }
}
