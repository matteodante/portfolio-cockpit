// The film's own set: the site's worlds, framed for the screen and moved by the beats of the track.
import * as THREE from 'three'
import { createFlightScene } from './scene'

const PROJECTS = [
  [
    'droneclean',
    ['DroneClean', 'Studio'],
    ['Removes the drone’s shadow', 'from your footage.'],
  ],
  [
    'video_editor',
    ['Video', 'Editor'],
    ['A free alternative', 'to After Effects.'],
  ],
  ['portico', ['Portico'], ['Direct3D 9 programs,', 'in a browser tab.']],
  [
    'portfolio_cockpit',
    ['Portfolio', 'Cockpit'],
    ['A website', 'you can fly through.'],
  ],
  ['filo', ['Filo'], ['An AI journal', 'with an encrypted memory.']],
  ['miniform', ['Miniform'], ['A self-hosted inbox', 'for contact forms.']],
  ['maestro', ['Maestro'], ['An AI tutor', 'on your iPhone.']],
  [
    'gymtree',
    ['GymTree'],
    ['A workout plan built', 'for the time between sets.'],
  ],
] as const
const FIRST = 52,
  BAR = 4,
  D = 0.12,
  LAUNCH = 48.5
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => {
  x = clamp(x)
  return x * x * x * (x * (6 * x - 15) + 10)
}
const out = (x: number) => 1 - (1 - clamp(x)) ** 4

/** Monotone cubic through the keys, still at both ends. */
function path(keys: [number, number][]) {
  const x = keys.map((k) => k[0]),
    y = keys.map((k) => k[1]),
    n = x.length
  const h = x.slice(1).map((v, i) => v - x[i]!),
    d = h.map((v, i) => (y[i + 1]! - y[i]!) / v)
  const m = x.map((_, i) =>
    i === 0 || i === n - 1 || d[i - 1]! * d[i]! <= 0
      ? 0
      : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!)
  )
  return (t: number) => {
    t = Math.max(x[0]!, Math.min(x[n - 1]!, t))
    let i = 0
    while (i < n - 2 && t > x[i + 1]!) i++
    const u = (t - x[i]!) / h[i]!,
      v = 1 - u
    return (
      y[i]! * (1 + 2 * u) * v * v +
      m[i]! * h[i]! * u * v * v +
      y[i + 1]! * u * u * (3 - 2 * u) -
      m[i + 1]! * h[i]! * u * u * v
    )
  }
}
const N = PROJECTS.length,
  END = FIRST + BAR * N
const stopAt = path([
  [LAUNCH, -1],
  ...PROJECTS.flatMap((_, i): [number, number][] => [
    [FIRST + BAR * i, i - D],
    [FIRST + BAR * i + 3.1, i + D],
  ]),
  [END + 0.9, N],
  [END + 2.4, N + 1],
])
/** The little story of an exhibit goes on by one step at every beat. */
const storyAt = (beat: number) => (i: number) => {
  const b = beat - FIRST - BAR * i
  if (b < 0) return 0.2 * clamp(1 + b / 1.5)
  const f = b % 1
  return Math.min(1, 0.2 + (0.8 * (Math.floor(b) + out(f / 0.8))) / 3.4)
}

type Line = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  w: number
  h: number
  home: THREE.Vector3
  delay: number
  side: number
}
function textPlane(
  text: string,
  font: string,
  px: number,
  color = '#f2ede3',
  outline = 0,
  dot = false
) {
  const K = 2,
    c = document.createElement('canvas'),
    x = c.getContext('2d')!
  x.font = `${font.split(' ')[0]} ${px * K}px ${font.split(' ').slice(1).join(' ')}`
  const w = Math.ceil(x.measureText(text + (dot ? '.' : '')).width) + 24 * K,
    h = Math.ceil(px * 1.5 * K)
  c.width = w
  c.height = h
  x.font = `${font.split(' ')[0]} ${px * K}px ${font.split(' ').slice(1).join(' ')}`
  x.textBaseline = 'alphabetic'
  x.lineJoin = 'round'
  if (outline) {
    x.strokeStyle = color
    x.lineWidth = outline * 2 * K
    x.strokeText(text, 12 * K, h * 0.72)
    x.fillStyle = '#05060a'
    x.fillText(text, 12 * K, h * 0.72)
  } else {
    x.fillStyle = color
    x.fillText(text, 12 * K, h * 0.72)
  }
  if (dot) {
    x.fillStyle = '#ff6b35'
    x.fillText('.', 12 * K + x.measureText(text).width, h * 0.72)
  }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 16
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      toneMapped: false,
      fog: false,
      depthWrite: false,
    })
  )
  mesh.renderOrder = 5
  return { mesh, w: w / K, h: h / K }
}

export async function mount(hero: any) {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'
  document.body.append(canvas)
  for (const [n, f] of [
    ['Unbounded', 'social-unbounded-900'],
    ['Space Grotesk', 'social-space-grotesk-500'],
  ] as const) {
    const face = new FontFace(n, `url(/fonts/${f}.ttf)`)
    document.fonts.add(await face.load())
  }
  const W = innerWidth,
    H = innerHeight,
    tall = H > W
  const f = await createFlightScene(
    canvas,
    PROJECTS.map((p) => p[0]) as any,
    false,
    () => {}
  )
  f.resize(W, H, devicePixelRatio)
  const { camera, scene, suit, pilot } = f
  const still = {
    stop: 0,
    time: 0,
    speed: 0,
    pointer: { x: 0, y: 0 },
    pad: {
      x: W * (tall ? 0.5 : 0.63),
      y: H * 0.6,
      height: H * (tall ? 0.36 : 0.5),
    },
    story: () => 0.5,
  }
  /** A point of the picture, `depth` in front of the camera. */
  const point = (px: number, py: number, depth: number) => {
    const far = new THREE.Vector3((px / W) * 2 - 1, 1 - (py / H) * 2, 0.5)
      .unproject(camera)
      .sub(camera.position)
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
    return camera.position.clone().addScaledVector(far, depth / far.dot(ahead))
  }
  const pixel = (depth: number) =>
    (2 * depth * Math.tan((camera.fov * Math.PI) / 360)) / H
  const texts = PROJECTS.map(([, name, about], i) => {
    f.placeCamera(i, 0, still as any)
    camera.updateMatrixWorld()
    const right = i % 2 === 1 && !tall,
      depth = f.station(i).distance * 0.9,
      u = pixel(depth)
    const group = new THREE.Group(),
      lines: Line[] = []
    const room = tall ? W * 0.86 : W * 0.375
    const probe = document.createElement('canvas').getContext('2d')!
    probe.font = '900 100px Unbounded'
    const size = Math.min(
      tall ? 120 : 148,
      (100 * room) / Math.max(...name.map((n) => probe.measureText(n).width))
    )
    const small = tall ? 42 : 46,
      height = name.length * size * 1.08 + 34 + about.length * small * 1.3
    const x0 = right ? W * 0.96 - room : W * (tall ? 0.07 : 0.05)
    let y = tall ? H * 0.95 - height : H / 2 - height / 2
    const add = (
      t: ReturnType<typeof textPlane>,
      base: number,
      delay: number
    ) => {
      const home = point(x0 - 12 + t.w / 2, base + t.h * (0.5 - 0.72), depth)
      t.mesh.scale.set(t.w * u, t.h * u, 1)
      t.mesh.quaternion.copy(camera.quaternion)
      t.mesh.position.copy(home)
      group.add(t.mesh)
      lines.push({ ...t, home, delay, side: right ? 1 : -1 })
    }
    name.forEach((n, k) => {
      y += size * (k ? 1.08 : 0.86)
      add(textPlane(n, '900 Unbounded', size), y, k * 0.12)
    })
    y += 34 + small * 0.3
    about.forEach((n, k) => {
      y += small * (k ? 1.3 : 1)
      add(textPlane(n, '500 "Space Grotesk"', small), y, 0.75 + k * 0.12)
    })
    scene.add(group)
    return {
      group,
      lines,
      u,
      x: new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion),
    }
  })
  // MY PROJECTS. stands on the way to the first one: the camera goes through it.
  const gate = new THREE.Group()
  {
    f.placeCamera(-1, 0.42, still as any)
    camera.updateMatrixWorld()
    const depth = 13,
      u = pixel(depth),
      big = tall ? 150 : 236
    for (const [t, y, o] of [
      ['MY', -0.62, 3],
      ['PROJECTS', 0.5, 0],
    ] as const) {
      const p = textPlane(t, '900 Unbounded', big, '#f2ede3', o, !o)
      p.mesh.scale.set(p.w * u, p.h * u, 1)
      p.mesh.position.copy(point(W / 2, H / 2 + y * big * 1.05, depth))
      p.mesh.quaternion.copy(camera.quaternion)
      gate.add(p.mesh)
    }
    scene.add(gate)
  }
  const m = new THREE.Matrix4(),
    a = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3()
  const bones = Object.keys(hero?.[0]?.bones ?? {})
    .map((n) => [n, pilot.getObjectByName(n)!] as const)
    .filter((b) => b[1])
  let previous = stopAt(LAUNCH),
    time = 40
  return {
    THREE,
    f,
    /** Draws the film at this beat; `dt` in seconds. */
    draw(beat: number, dt: number) {
      time = 40 + ((beat - LAUNCH) * 60) / 132
      const stop = stopAt(beat),
        speed = dt > 0 ? (stop - previous) / dt : 0
      previous = stop
      for (const [i, t] of texts.entries()) {
        const b = beat - FIRST - BAR * i
        t.group.visible = b > -1.1 && b < BAR + 0.4
        for (const l of t.lines) {
          const k = out((b + 0.45 - l.delay) / 0.75),
            away = ease((b - 3.05) / 0.7)
          l.mesh.position
            .copy(l.home)
            .addScaledVector(t.x, l.side * (1 - k) * 420 * t.u)
          l.mesh.material.opacity =
            clamp((b + 0.45 - l.delay) / 0.3) * (1 - away)
        }
      }
      gate.visible = beat < FIRST
      for (const x of gate.children)
        (x as Line['mesh']).material.opacity =
          ease((beat - LAUNCH - 0.3) / 0.45) * (1 - ease((beat - 51.35) / 0.4))
      f.render({
        ...still,
        stop,
        time,
        speed,
        story: storyAt(beat),
        after() {
          // He arrives from the home page as he was there, then takes his own flight.
          const film = (((beat - LAUNCH) * 60) / 132) * 60,
            k = 1 - ease((film - 12) / 24)
          if (!hero || k <= 0) return
          const n = Math.min(hero.length - 1, Math.max(0, film)),
            g = hero[Math.floor(n)],
            h = hero[Math.min(hero.length - 1, Math.floor(n) + 1)],
            u = n % 1
          camera.fov = 70 * k + camera.fov * (1 - k)
          camera.view!.offsetX *= 1 - k
          camera.view!.offsetY *= 1 - k
          camera.updateProjectionMatrix()
          const put = (
            x: any,
            p: THREE.Vector3,
            r: THREE.Quaternion,
            z: THREE.Vector3
          ) =>
            m
              .fromArray(x.suit)
              .premultiply(camera.matrixWorld)
              .multiply(new THREE.Matrix4().makeTranslation(0, 0.86, 0))
              .decompose(p, r, z)
          const p2 = new THREE.Vector3(),
            r2 = new THREE.Quaternion(),
            z2 = new THREE.Vector3()
          put(g, a, q, s)
          put(h, p2, r2, z2)
          a.lerp(p2, u)
          q.slerp(r2, u)
          suit.root.position.lerp(a, k)
          suit.root.quaternion.slerp(q, k)
          suit.root.scale.lerp(s, k)
          for (const [name, bone] of bones)
            bone.quaternion.slerp(q.fromArray(g.bones[name]), k)
        },
      } as any)
    },
  }
}
;(window as any).mountStage = mount
