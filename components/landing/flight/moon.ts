import * as THREE from 'three'
import { canvasTexture, part, smooth } from '@/components/landing/flight/kit'

const SIZE = 190
const RADIUS = 150

function randomizer(start: number) {
  let seed = start
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const lattice = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}
function noise(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const u = smooth(x - ix, 0, 1)
  const v = smooth(y - iy, 0, 1)
  const top = lattice(ix, iy) * (1 - u) + lattice(ix + 1, iy) * u
  const low = lattice(ix, iy + 1) * (1 - u) + lattice(ix + 1, iy + 1) * u
  return top * (1 - v) + low * v
}

function regolith() {
  const random = randomizer(9)
  const texture = canvasTexture(512, 512, (c) => {
    const image = c.createImageData(512, 512)
    for (let i = 0; i < 512 * 512; i++) {
      const value = 122 + (random() - 0.5) * 34
      image.data.set([value, value, value, 255], i * 4)
    }
    c.putImageData(image, 0, 0)
    for (let i = 0; i < 420; i++) {
      const r = 1.5 + random() ** 5 * 30
      const x = random() * 512
      const y = random() * 512
      const pit = c.createRadialGradient(x, y, 0, x, y, r)
      pit.addColorStop(0, 'rgba(20,20,20,.75)')
      pit.addColorStop(0.7, 'rgba(70,70,70,.4)')
      pit.addColorStop(0.86, 'rgba(235,235,235,.55)')
      pit.addColorStop(1, 'rgba(128,128,128,0)')
      c.fillStyle = pit
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
    }
  })
  texture.colorSpace = THREE.NoColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(44, 44)
  return texture
}

/** The last stop. The group's origin is the spot where the boots touch down. */
export function createMoon(detail: number, environment: THREE.Texture) {
  const group = new THREE.Group()
  const random = randomizer(4242)
  const craters = Array.from({ length: 150 }, () => {
    const radius = 0.7 + random() ** 4 * 13
    return {
      x: (random() - 0.5) * SIZE * 0.9,
      z: (random() - 0.62) * SIZE * 0.9,
      radius,
    }
  }).filter(({ x, z, radius }) => Math.hypot(x, z - 3) > radius * 1.5 + 4)

  const height = (x: number, z: number) => {
    let y = -(x * x + z * z) / (2 * RADIUS)
    y += (noise(x * 0.06, z * 0.06) - 0.5) * 3.4
    y += (noise(x * 0.23 + 9, z * 0.23) - 0.5) * 0.7
    for (const crater of craters) {
      const d = Math.hypot(x - crater.x, z - crater.z) / crater.radius
      if (d > 1.7) continue
      const depth = crater.radius * 0.3
      y +=
        d < 1
          ? depth * (d * d * 1.35 - 1)
          : depth * 0.35 * (1 - smooth(d, 1, 1.7))
    }
    return y
  }
  const base = height(0, 0)
  const ground = (x: number, z: number) => {
    const near = smooth(Math.hypot(x, z), 1.5, 9)
    return (height(x, z) - base) * near
  }

  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, detail, detail).rotateX(
    -Math.PI / 2
  )
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    // Pack the vertices around the landing site, where the camera ends up.
    const spread = (value: number) => {
      const k = value / (SIZE / 2)
      return (0.3 * k + 0.7 * k * Math.abs(k)) * (SIZE / 2)
    }
    const x = spread(position.getX(i))
    const z = spread(position.getZ(i))
    position.setXYZ(i, x, ground(x, z), z)
  }
  geometry.computeVertexNormals()
  const bump = regolith()
  // UVs follow the packed positions, so the grain keeps one scale.
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, position.getX(i) / SIZE + 0.5, position.getZ(i) / SIZE + 0.5)
  const soil = new THREE.MeshStandardMaterial({
    color: 0x5f5852,
    roughness: 1,
    bumpMap: bump,
    bumpScale: 2.4,
    roughnessMap: bump,
    // Its own copy: the ground stays far darker than the glossy suit.
    envMap: environment,
    envMapIntensity: 0.045,
  })
  part(group, geometry, soil).castShadow = false

  const rock = new THREE.IcosahedronGeometry(1, 3)
  const corners = rock.getAttribute('position')
  for (let i = 0; i < corners.count; i++) {
    const x = corners.getX(i)
    const y = corners.getY(i)
    const z = corners.getZ(i)
    const k = 0.62 + 0.62 * noise(x * 1.7 + 5, y * 1.7 + z * 2.3 + 9)
    corners.setXYZ(i, x * k, y * k * 0.75, z * k)
  }
  rock.computeVertexNormals()
  const rocks = new THREE.InstancedMesh(rock, soil, 130)
  const matrix = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const euler = new THREE.Euler()
  for (let i = 0; i < rocks.count; i++) {
    const a = random() * Math.PI * 2
    const r = 6 + random() ** 1.7 * 44
    let x = Math.cos(a) * r
    const z = Math.sin(a) * r
    // Nothing stands right behind the astronaut.
    if (Math.abs(x) < 6) x += x < 0 ? -6 : 6
    const size = 0.03 + random() ** 6 * 0.75
    matrix.compose(
      new THREE.Vector3(x, ground(x, z) + size * 0.2, z),
      turn.setFromEuler(euler.set(random() * 6, random() * 6, random() * 6)),
      new THREE.Vector3(size, size, size)
    )
    rocks.setMatrixAt(i, matrix)
  }
  rocks.castShadow = true
  rocks.receiveShadow = true
  group.add(rocks)

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(11, 64, 48),
    new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW, vLocal, vView;
        void main() {
          vLocal = normalize(position);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 world = modelMatrix * vec4(position, 1.);
          vView = normalize(cameraPosition - world.xyz);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float time;
        varying vec3 vNormalW, vLocal, vView;
        float hash(vec3 p) {
          p = fract(p * .3183099 + .1); p *= 17.;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float noise(vec3 x) {
          vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
            mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
            mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float fbm(vec3 p) {
          float v = 0., a = .5;
          for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.07 + 3.; a *= .5; }
          return v;
        }
        void main() {
          vec3 n = normalize(vNormalW);
          float land = smoothstep(.5, .54, fbm(vLocal * 2.1 + 4.));
          float drift = time * .01;
          float cloud = smoothstep(.5, .74, fbm(vLocal * vec3(3., 5.4, 3.) + fbm(vLocal * 4. + drift) * 1.6 + drift));
          vec3 color = mix(vec3(.012, .07, .2), mix(vec3(.1, .13, .045), vec3(.3, .2, .1), fbm(vLocal * 6.)), land);
          color = mix(color, vec3(.86), cloud * .9);
          float day = smoothstep(-.12, .55, dot(n, normalize(vec3(-.75, .5, .42))));
          float rim = pow(1. - max(dot(n, normalize(vView)), 0.), 3.);
          vec3 lit = color * day * 1.5 + vec3(.16, .42, 1.) * rim * (.12 + day * 1.1);
          gl_FragColor = vec4(lit, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
  )
  group.add(earth)

  // Dust thrown outwards by the last burn, a pure function of the descent.
  const COUNT = 260
  const seeds = new Float32Array(COUNT * 3)
  for (let i = 0; i < COUNT; i++)
    seeds.set([random() * Math.PI * 2, random(), random()], i * 3)
  const dustGeometry = new THREE.BufferGeometry()
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3))
  const blow = { value: 0 }
  const scale = { value: 1 }
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { blow, scale },
      vertexShader: /* glsl */ `
        uniform float blow, scale;
        varying float vAlpha;
        void main() {
          float t = blow * (.55 + position.y * .45);
          float r = .25 + sqrt(t) * (1.2 + position.y * 3.6);
          vec3 p = vec3(cos(position.x) * r,
            .08 + sin(3.1416 * t) * (.12 + position.z * .5),
            sin(position.x) * r);
          vAlpha = sin(3.1416 * clamp(t, 0., 1.)) * (.1 + position.z * .16);
          vec4 view = modelViewMatrix * vec4(p, 1.);
          gl_PointSize = scale * (.35 + position.z * .9) * (.4 + t) / -view.z;
          gl_Position = projectionMatrix * view;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(vec3(.62, .54, .46), vAlpha * (1. - smoothstep(0., 1., d)));
        }
      `,
    })
  )
  dust.frustumCulled = false
  group.add(dust)

  return {
    group,
    earth,
    update(landing: number, time: number, pointScale: number) {
      blow.value = 1.9 * smooth(landing, 0.66, 1)
      scale.value = pointScale
      earth.material.uniforms.time!.value = time
    },
  }
}
