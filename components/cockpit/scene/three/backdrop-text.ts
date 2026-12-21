import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { type FontData, FontLoader } from 'three/addons/loaders/FontLoader.js'
import {
  abs,
  mix,
  normalLocal,
  positionLocal,
  sin,
  smoothstep,
  texture3D,
  uniform,
  vec2,
  vec3,
} from 'three/tsl'
import * as THREE from 'three/webgpu'
import helvetikerBold from '@/assets/fonts/helvetiker-bold.typeface.json'
import { gravityVertex } from '@/components/cockpit/scene/blackhole/gravity'

const TRACKING = 0.245
const WORD_SPACE = 1.06
const DRIFT = 0.068
const NAME = 'MATTEO DANTE'

// Give the original outlines more air without modifying the shared font.
// Parsed lazily so homepage standby does not pay typeface setup cost.
const data = helvetikerBold as unknown as FontData
let cachedFont: {
  font: ReturnType<FontLoader['parse']>
  glyphs: Record<string, FontData['glyphs'][string]>
} | null = null

const USED_CHARS = new Set(NAME)

function getFont() {
  if (cachedFont) return cachedFont
  const glyphs: Record<string, FontData['glyphs'][string]> = {}
  for (const key of USED_CHARS) {
    const glyph = data.glyphs[key]
    if (!glyph) continue
    glyphs[key] = {
      ...glyph,
      ha:
        key === ' '
          ? WORD_SPACE * data.resolution
          : glyph.ha + TRACKING * data.resolution,
    }
  }
  cachedFont = {
    font: new FontLoader().parse({ ...data, glyphs }),
    glyphs,
  }
  return cachedFont
}

type BackdropTextOptions = {
  deferMesh?: boolean
}

export function createBackdropText(
  scene: THREE.Scene,
  renderer: THREE.WebGPURenderer,
  volume: THREE.Data3DTexture,
  opts?: BackdropTextOptions
) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environmentTarget = pmrem.fromScene(room, 0.04)
  const envTexture = environmentTarget.texture
  room.dispose()
  pmrem.dispose()

  const reduced =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  const clock = uniform(0)
  const light = new THREE.PointLight(0xff943d, 88, 0, 1)
  light.position.set(0, 14.4, -250)
  light.layers.enableAll()
  scene.add(light)

  let lastAspect = 1
  let built: {
    mesh: THREE.Mesh
    dispose: () => void
  } | null = null

  const ensureMesh = () => {
    if (built) return
    const { font, glyphs } = getFont()
    const size = 5.75
    const shapes = font.generateShapes(NAME, size)
    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth: size * 0.15,
      curveSegments: 12,
      bevelThickness: size * 0.028,
      bevelSize: size * 0.009,
      bevelSegments: 3,
    })
    geo.computeBoundingBox()
    const center = geo.boundingBox!.getCenter(new THREE.Vector3())
    geo.center()

    const drift = clock.mul(DRIFT)
    // Sample the same volume as the planets. Coordinates are measured in
    // letter heights, continuous across the faces, bevels and surrounding gas.
    const p = positionLocal.xy.div(size)
    const flow = (rate: number, speed: number, offset: number) =>
      texture3D(
        volume,
        vec3(
          p
            .mul(vec2(0.65, 1.7))
            .mul(rate)
            .add(vec2(drift.mul(speed), offset)),
          positionLocal.z.div(size).add(drift).add(offset)
        ).div(volume.image.width)
      ).r
    const cloud = flow(1.7, 1.2, 0.5)
      .mul(0.64)
      .add(flow(5.2, -2.1, 7.3).mul(0.26))
      .add(flow(18, 3, 13.4).mul(0.1))
    const crest = cloud.sub(0.5).mul(0.52).add(p.y)
    const apricot = vec3(1, 0.32, 0.092)
    const ivory = vec3(1, 0.84, 0.63)
    const face = mix(apricot, ivory, smoothstep(-0.49, 0.38, crest))
    const glint = sin(p.x.mul(0.82).add(drift.mul(3)))
      .mul(0.08)
      .add(0.93)
    const mat = new THREE.MeshPhysicalNodeMaterial({
      color: 0x341c11,
      metalness: 0.38,
      roughness: 0.48,
      envMap: envTexture,
      envMapIntensity: 0.35,
    })
    mat.emissiveNode = face
      .mul(glint)
      .mul(cloud.mul(0.56).add(0.57))
      .mul(abs(normalLocal.z).mul(0.84).add(0.16))
    mat.vertexNode = gravityVertex
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    // A second, rounded bevel catches light along the edges from any angle.
    const haloGeo = new THREE.ExtrudeGeometry(shapes, {
      depth: size * 0.15,
      curveSegments: 10,
      bevelSize: size * 0.052,
      bevelThickness: size * 0.067,
      bevelSegments: 5,
    })
    haloGeo.translate(-center.x, -center.y, -center.z)
    const gas = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    })
    gas.vertexNode = gravityVertex
    gas.colorNode = apricot.mul(cloud.mul(0.65).add(0.2))
    gas.opacityNode = abs(normalLocal.z).pow(0.85).mul(0.32)
    const veil = new THREE.Mesh(haloGeo, gas)
    veil.frustumCulled = false
    mesh.add(veil)

    const firstWord = NAME.split(' ')[0]!
    const advance = Array.from(firstWord).reduce(
      (x, c) => x + glyphs[c]!.ha / data.resolution,
      0
    )
    const gap = advance + (WORD_SPACE - TRACKING) * 0.5 - center.x / size
    const spark = new THREE.MeshBasicNodeMaterial()
    spark.vertexNode = gravityVertex
    spark.colorNode = vec3(1, 0.64, 0.31).mul(
      sin(drift.mul(6)).mul(0.4).add(3.2)
    )
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(size * 0.08),
      spark
    )
    star.position.x = gap * size
    star.scale.y = 1.65
    star.frustumCulled = false
    mesh.add(star)
    mesh.position.copy(light.position)
    mesh.scale.setScalar(Math.min(1, lastAspect * 1.72))
    scene.add(mesh)

    built = {
      mesh,
      dispose() {
        scene.remove(mesh)
        geo.dispose()
        mat.dispose()
        spark.dispose()
        star.geometry.dispose()
        veil.geometry.dispose()
        gas.dispose()
      },
    }
  }

  if (!opts?.deferMesh) ensureMesh()

  const textBounds = new THREE.Sphere(light.position.clone(), 62)
  const bhAxis = new THREE.Vector3()
  const toText = new THREE.Vector3()

  return {
    get mesh() {
      return built?.mesh ?? null
    },
    light,
    environment: envTexture,
    ensureMesh,
    update(
      dt: number,
      aspect: number,
      camera?: THREE.PerspectiveCamera,
      frustum?: THREE.Frustum
    ) {
      lastAspect = aspect
      if (!built) return
      if (!reduced) clock.value += dt
      built.mesh.scale.setScalar(Math.min(1, aspect * 1.72))
      if (camera && frustum) {
        let lensed = false
        const camDist = camera.position.length()
        if (camDist > 1e-4) {
          bhAxis.copy(camera.position).multiplyScalar(-1 / camDist)
          toText.subVectors(light.position, camera.position)
          const centerAlong = toText.dot(bhAxis)
          const farEdge = centerAlong + textBounds.radius
          if (farEdge > 14) {
            const perpSq = Math.max(
              0,
              toText.lengthSq() - centerAlong * centerAlong
            )
            const minPerp = Math.max(0, Math.sqrt(perpSq) - textBounds.radius)
            const minProjected = (minPerp * camDist) / Math.max(1, farEdge)
            lensed = minProjected < 112
          }
        }
        built.mesh.visible = lensed || frustum.intersectsSphere(textBounds)
      } else {
        built.mesh.visible = true
      }
    },
    dispose() {
      built?.dispose()
      built = null
      scene.remove(light)
      environmentTarget.dispose()
    },
  }
}
