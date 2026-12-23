// The opening's subjects that live in the game: the same arc as arcs.py, at the same place of a 4:5 picture.
// The arc has a radius of 0.8 of the picture's width and its top is in the middle.
;(() => {
  const f = window.__film,
    S = f.shots
  const v = (...a) => new f.THREE.Vector3(...a)
  /** A view whose optical axis is the centre of the arc, far below the picture. `r` is the radius of a ball at distance `d`. */
  const arc = (d, r, ball = true) => {
    const W = innerWidth,
      H = innerHeight,
      R = 0.8 * W,
      full = 2 * (H / 2 + R)
    const tan = ball ? r / Math.sqrt(d * d - r * r) : r / d
    return {
      fov: (2 * Math.atan((tan * full) / 2 / R) * 180) / Math.PI,
      view: [W, full, 0, 0, W, H],
    }
  }
  const planet =
    (
      i,
      {
        angle = 0.9,
        near = 3,
        tilt = 0.1,
        turn = 0.0,
        light = {},
        spin = 0,
        size = 1,
      }
    ) =>
    ({ p, w }) => {
      f.clearRocks()
      for (const x of w.planets.planets) x.orbit.angularSpeed = 0
      f.stage({
        key: 0,
        disk: 1.2,
        rim: 0.1,
        fill: 0.01,
        exposure: 0.95,
        bloom: [0.3, 0.7, 1],
        ...light,
      })
      p.phase = 'flying'
      p.aboard = true
      const x = w.planets.planets[i],
        c = x.group.position.clone(),
        r = x.data.radius * size
      const out = c.clone().setY(0).normalize()
      return {
        move: () => {
          p.position.set(0, 0, -400)
          p.velocity.set(0, 0, 0)
        },
        camera: (t) => {
          const dir = out
            .clone()
            .applyAxisAngle(v(0, 1, 0), angle + turn * t)
            .multiplyScalar(Math.cos(tilt))
            .setY(Math.sin(tilt))
          const at = c.clone().addScaledVector(dir, r * near)
          for (const y of w.planets.planets)
            if (y !== x) y.group.visible = false
          return { at: at.toArray(), look: c.toArray(), ...arc(r * near, r) }
        },
      }
    }
  S.arc_moon = planet(0, {
    angle: 1.75,
    turn: 0.12,
    tilt: 0.12,
    light: { rim: 0.02, fill: 0.004 },
  })
  S.arc_giant = planet(1, {
    angle: 2.2,
    turn: 0.1,
    tilt: 0.25,
    light: { rim: 0.2 },
  })
  S.arc_lava = planet(2, {
    angle: 0.5,
    turn: 0.12,
    tilt: 0.15,
    light: { bloom: [0.55, 0.8, 0.9] },
  })
  S.arc_aurora = planet(3, {
    angle: 0.6,
    turn: 0.12,
    tilt: 0.3,
    size: 1.06,
    light: { bloom: [0.5, 0.8, 0.8] },
  })
  S.arc_night = planet(4, {
    angle: 0.25,
    turn: 0.07,
    tilt: 0.25,
    near: 2.4,
    light: { bloom: [0.45, 0.8, 0.9] },
  })
  // The rings, seen along their axis.
  S.arc_rings = ({ p, w }) => {
    f.clearRocks()
    for (const x of w.planets.planets) x.orbit.angularSpeed = 0
    f.stage({
      key: 0,
      disk: 1.6,
      rim: 0.4,
      fill: 0.02,
      exposure: 1.05,
      bloom: [0.3, 0.7, 1],
    })
    const { THREE } = f,
      x = w.planets.planets[1],
      c = x.group.position.clone()
    const n = v(0, 0, 1).applyQuaternion(
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(Math.PI / 2 - 0.28, 0.2, 0)
      )
    )
    if (n.y < 0) n.negate()
    return {
      move: () => {
        p.position.set(0, 0, -400)
        p.velocity.set(0, 0, 0)
      },
      camera: (t) => {
        const at = c.clone().addScaledVector(n, 52),
          up = v(1, 0, 0).applyAxisAngle(n, 2.2 + t * 0.12)
        for (const y of w.planets.planets) if (y !== x) y.group.visible = false
        return {
          at: at.toArray(),
          look: c.toArray(),
          up,
          ...arc(52, 23.6, false),
        }
      },
    }
  }
  // The photon ring: the brightest arc of all.
  S.arc_hole = ({ p, w }) => {
    f.clearRocks()
    f.stage({ exposure: 0.85, bloom: [0.4, 0.7, 1] })
    return {
      move: () => {
        p.position.set(0, 0, -400)
        p.velocity.set(0, 0, 0)
      },
      camera: (t) => {
        for (const y of w.planets.planets) y.group.visible = false
        const a = Math.PI + 0.2 + t * 0.05,
          d = 66
        return {
          at: [d * Math.sin(a), 5, d * Math.cos(a)],
          look: [0, 0, 0],
          ...arc(d, 13.4, false),
        }
      },
    }
  }
})()
