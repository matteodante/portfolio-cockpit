// The trailer's shots. One hard key from the hole, almost no fill, long lenses, cameras bolted to something or barely moving.
// Every shot is composed twice: `pick(wide, tall)`, 16:9 and 4:5. Units are the game's: the hole's shadow is 13 wide, the ship 6.6 long.
;(() => {
  const f = window.__film,
    S = f.shots,
    { ease } = f
  const T = () => f.THREE
  const v = (...a) => new (T().Vector3)(...a)
  const lerp = (a, b, k) => a + (b - a) * k
  const pick = (wide, tall) => (innerHeight > innerWidth ? tall : wide)
  f.lens = { x: 0, y: 0 }

  /** Light of one shot. `from`: where the key comes from (default: the hole). */
  f.stage = ({
    key = 5,
    color = 0xffc79a,
    from,
    rim = 0.5,
    rimColor = 0x9fc4ff,
    rimFrom,
    fill = 0.03,
    env = 0.1,
    exposure = 1,
    bloom = [0.5, 0.7, 1],
    disk = 0,
    size = 9,
    show,
  } = {}) => {
    const t = T(),
      s = f.scene,
      r = f.renderer
    f.keyLight?.parent?.remove(f.keyLight, f.keyLight.target)
    const k = (f.keyLight = new t.DirectionalLight(color, key))
    k.castShadow = true
    k.shadow.mapSize.set(4096, 4096)
    Object.assign(k.shadow.camera, {
      left: -size,
      right: size,
      top: size,
      bottom: -size,
      near: 1,
      far: 120,
    })
    k.shadow.bias = -0.0004
    k.shadow.normalBias = 0.025
    k.layers.enableAll()
    s.add(k, k.target)
    r.toneMappingExposure = exposure
    if (f.bloom)
      [f.bloom.strength.value, f.bloom.radius.value, f.bloom.threshold.value] =
        bloom
    s.traverse((o) => {
      if (!o.isMesh || !o.material || o.isInstancedMesh) return
      for (const m of [o.material].flat()) if (m.envMap) m.envMapIntensity = env
      const n = o.material.name ?? ''
      if (/^\d\d \| /.test(n)) {
        o.castShadow = !/Solar screen|Amber|Ion/.test(n)
        o.receiveShadow = true
        if (o.material.vertexNode) {
          o.material.vertexNode = null
          o.material.needsUpdate = true
        }
      }
    })
    const all = []
    s.traverse((o) => o.isLight && all.push(o))
    f.light = (dt, p) => {
      if (show)
        f.world().planets.planets.forEach((x, i) => {
          x.group.visible = show.includes(i)
        })
      const at = f.subject ?? p.position
      for (const l of all) {
        if (l === k) continue
        if (l.isAmbientLight || l.isHemisphereLight)
          l.intensity = fill * (l.isHemisphereLight ? 1 : 0.3)
        else if (l.isDirectionalLight) {
          l.intensity = rim
          l.color.setHex(rimColor)
          if (rimFrom) l.position.set(...rimFrom)
        } else if (l === f.lights.diskLight) l.intensity = disk * 155
        else if (l === f.lights.ringLight) l.intensity = disk * 20
      }
      const d = (from ? v(...from) : at.clone().negate()).normalize()
      k.target.position.copy(at)
      k.position.copy(at).addScaledVector(d, 60)
      k.target.updateMatrixWorld()
    }
  }
  const fly = (p, at, dir, speed = 0, bank = 0) => {
    p.phase = 'flying'
    p.aboard = true
    p.shattered = p.ejected = false
    p.impactGrace = 0
    p.position.set(...at)
    p.forward
      .set(...dir)
      .setY(0)
      .normalize()
    p.up.set(0, 1, 0).applyAxisAngle(p.forward, bank)
    p.velocity.copy(p.forward).multiplyScalar(speed)
  }
  const foot = (p, at, dir) => {
    fly(p, at, dir)
    p.aboard = false
    p.shipPosition.set(0, -300, -2000)
    p.anchoredTo = null
  }
  /** A point of the ship's own frame: x to its left, y up, z forward. */
  const on = (p, x, y, z) => {
    const r = v().crossVectors(p.up, p.forward).normalize()
    return p.position
      .clone()
      .addScaledVector(r, x)
      .addScaledVector(p.up, y)
      .addScaledVector(p.forward, z)
  }
  const still = (w) => {
    for (const x of w.planets.planets) x.orbit.angularSpeed = 0
  }

  // Bolted to the hull: the engine burns in the foreground, the hole swings into the picture as the ship banks.
  S.t2 = ({ p, f, w }) => {
    f.clearRocks()
    still(w)
    f.stage({
      key: 6,
      exposure: 0.95,
      rim: 0.25,
      fill: 0.02,
      bloom: [0.4, 0.6, 1],
    })
    return {
      keys: ['KeyW'],
      move: (t) => {
        const a = 0.62 - 0.2 * ease(t / 3.2)
        fly(
          p,
          [-22, 0, -66 + t * 3],
          [Math.sin(a), 0, Math.cos(a)],
          8,
          -0.34 * ease(t / 2.6)
        )
      },
      camera: () => ({
        at: on(p, 2.75, 1.75, -4.4).toArray(),
        look: on(p, pick(0.75, 0.05), 1.25, 6).toArray(),
        up: p.up,
        fov: pick(46, 60),
        focus: 4.5,
        aperture: 0.03,
      }),
    }
  }
  // Profile, half of the helmet in the dark.
  S.t3 = ({ p, f, w }) => {
    f.clearRocks()
    still(w)
    f.stage({
      key: 3.4,
      exposure: 0.8,
      rim: 0.08,
      fill: 0.002,
      env: 0.12,
      size: 3,
      bloom: [0.35, 0.6, 1.2],
      show: [],
    })
    foot(p, [30, 0, -70], [-0.36, 0, 0.93])
    return {
      move: () => {
        p.position.set(30, 0, -70)
        p.velocity.set(0, 0, 0)
      },
      camera: (t) => {
        const h = f.scene.getObjectByName('Head').getWorldPosition(v())
        h.y += 0.2
        const side = v(0, 1, 0).cross(p.forward),
          a = 0.25 + t * 0.07
        const q = h
          .clone()
          .addScaledVector(side, 3.4 * Math.cos(a))
          .addScaledVector(p.forward, 3.4 * Math.sin(a))
        q.y += 0.02
        const l = h.clone().addScaledVector(p.forward, pick(0.42, 0.16))
        return {
          at: q.toArray(),
          look: l.toArray(),
          fov: pick(15, 21),
          focus: 3.3,
          aperture: 0.002,
        }
      },
    }
  }
  // One point of perspective: a grain of light and the whole hole.
  S.t6 = ({ p, f, w }) => {
    f.clearRocks()
    still(w)
    f.stage({
      key: 4,
      exposure: 0.85,
      rim: 0.1,
      fill: 0.01,
      bloom: [0.45, 0.8, 1],
      show: [],
    })
    return {
      keys: ['KeyW'],
      move: (t) => fly(p, [0, -7.2, -64 + t * 2.2], [0, 0, 1], 7),
      camera: (t) => ({
        at: [0, 3.2 - t * 0.1, -124 + t * 1.7],
        look: [0, pick(0.5, -1), 0],
        fov: pick(25, 32),
        focus: 70,
      }),
    }
  }
  // Lava: skimming the horizon of a burning world.
  S.t8 = ({ p, f, w }) => {
    f.clearRocks()
    still(w)
    f.stage({
      key: 5,
      exposure: 0.9,
      rim: 0.5,
      rimColor: 0xff5a22,
      rimFrom: [0, -1, 0],
      fill: 0.012,
      disk: 0.6,
      bloom: [0.6, 0.8, 0.9],
      show: [2],
    })
    const c = w.planets.planets[2].group.position.clone(),
      out = c.clone().setY(0).normalize(),
      side = v(0, 1, 0).cross(out)
    return {
      keys: ['KeyW'],
      move: (t) => {
        const a = 0.5 - t * 0.17
        p.phase = 'flying'
        p.aboard = true
        p.position
          .copy(c)
          .addScaledVector(side, 14.6 * Math.sin(a))
          .addScaledVector(out, -2)
          .setY(14.6 * Math.cos(a))
        p.forward
          .copy(side)
          .multiplyScalar(-Math.cos(a))
          .setY(Math.sin(a))
          .normalize()
        p.up.copy(p.position).sub(c).normalize()
        p.up.addScaledVector(p.forward, -p.up.dot(p.forward)).normalize()
        p.velocity.copy(p.forward).multiplyScalar(6)
      },
      camera: (t) => {
        const q = c
          .clone()
          .addScaledVector(out, 15)
          .addScaledVector(side, 1 - t * 0.6)
        q.y = 12.4 + t * 0.2
        const l = c
          .clone()
          .addScaledVector(out, -8)
          .addScaledVector(side, 0.5 - t * 0.6)
        l.y = 13.4
        return {
          at: q.toArray(),
          look: l.toArray(),
          fov: pick(40, 48),
          focus: 17,
          aperture: 0.05,
        }
      },
    }
  }
  // Behind the rock: a black mass, and the lamps of a ship that has not seen it.
  S.t9 = ({ p, f }) => {
    f.clearRocks()
    f.stage({
      key: 6,
      exposure: 0.9,
      rim: 0.12,
      fill: 0.004,
      bloom: [0.5, 0.8, 1],
      show: [],
    })
    f.rock(0, v(5.2, -0.6, -70), 2.6, 0.25)
    return {
      keys: ['KeyW'],
      move: (t) =>
        fly(p, [-15 + t * 3.4, 0.4, -52 - t * 1.6], [0.9, 0, -0.42], 10),
      camera: (t) => ({
        at: [8.4 - t * 0.9, 0.7, -80],
        look: [pick(-1.5, -4), 0.8, -50],
        fov: pick(40, 48),
        focus: 30,
        aperture: 0.035,
      }),
    }
  }
  // The crash: low, long lens, silhouettes on fire.
  const crash =
    (view) =>
    ({ p, f }) => {
      f.clearRocks()
      f.stage({
        key: 6,
        exposure: 0.9,
        rim: 0.5,
        rimFrom: [-10, 14, -60],
        fill: 0.012,
        bloom: [0.55, 0.75, 1],
        size: 12,
        show: [],
      })
      const dir = v(1, 0, 0.1).normalize(),
        start = v(-27, 0, -73),
        s = 26
      fly(p, start.toArray(), dir.toArray(), s)
      const out = v(0, 1, 0).cross(dir).normalize(),
        hit = start
          .clone()
          .addScaledVector(dir, s + 4.1)
          .addScaledVector(out, -1.2)
      f.rock(0, hit, 2.05, 0.5)
      let world = 0
      return {
        keys: ['KeyW'],
        rate: (t) =>
          t < 1
            ? 1
            : 1 - 0.88 * ease((t - 1) / 0.12) + 0.06 * ease((t - 3) / 1),
        move: (t, dt) => {
          world += dt
          if (p.aboard) p.velocity.copy(dir).multiplyScalar(s)
        },
        camera: () =>
          view({
            p,
            hit,
            dir,
            world,
            body: () => {
              const a = p.position.clone()
              if (p.ejected) {
                const u = Math.min(1, p.stunElapsed / 1.72)
                a.y += 21.6 * u * (1 - u) ** 2
              }
              return a
            },
          }),
      }
    }
  S.t10 = crash(({ hit, dir, world }) => {
    const e = hit.clone().addScaledVector(dir, -2.4 + world * 0.5)
    e.z -= 21
    e.y = -1.7
    const l = hit.clone().addScaledVector(dir, -1.6 + world * 0.3)
    l.y = pick(1.1, 1.6)
    return {
      at: e.toArray(),
      look: l.toArray(),
      fov: pick(26, 33),
      roll: 0.05,
      focus: 20.5,
      aperture: 0.045,
    }
  })
  // The same instant from ahead: the pilot comes out of the light, glass before him.
  S.t11 = crash(({ hit, dir, body, p }) => {
    const a = body(),
      e = hit.clone().addScaledVector(dir, 9.5)
    e.y = 3.6
    e.z -= 5.5
    const l = p.ejected ? a : hit.clone().setY(1.5)
    return {
      at: e.toArray(),
      look: l.toArray(),
      fov: pick(32, 40),
      roll: -0.08,
      focus: e.distanceTo(l),
      aperture: 0.04,
    }
  })
})()
