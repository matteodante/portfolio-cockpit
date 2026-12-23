// Runs inside the game: a director that owns the camera, the actors and the time of one shot.
;(() => {
  const f = (window.__film ??= {})
  const css = document.createElement('style')
  css.textContent =
    '.cockpit-hud,.ship-board-tip,.home-assistant,.analytics-controls,.cockpit-hint,[data-sonner-toaster]{display:none!important}*{cursor:none!important}'
  const ease = (x) => {
    x = Math.max(0, Math.min(1, x))
    return x * x * x * (x * (6 * x - 15) + 10)
  }
  // Keys [t, x, y, z ...]: a smooth curve through every key, still at both ends.
  const curve = (keys, t) => {
    const n = keys.length
    if (t <= keys[0][0]) return keys[0].slice(1)
    if (t >= keys[n - 1][0]) return keys[n - 1].slice(1)
    let i = 0
    while (keys[i + 1][0] < t) i++
    const a = keys[i],
      b = keys[i + 1],
      h = b[0] - a[0],
      u = (t - a[0]) / h
    const slope = (k, c) =>
      k === 0 || k === n - 1
        ? f.loose
          ? (keys[Math.min(k + 1, n - 1)][c] - keys[Math.max(k - 1, 0)][c]) /
            (keys[Math.min(k + 1, n - 1)][0] - keys[Math.max(k - 1, 0)][0])
          : 0
        : (keys[k + 1][c] - keys[k - 1][c]) / (keys[k + 1][0] - keys[k - 1][0])
    return a.slice(1).map((v, j) => {
      const c = j + 1,
        m0 = slope(i, c) * h,
        m1 = slope(i + 1, c) * h
      return (
        v * (2 * u ** 3 - 3 * u * u + 1) +
        m0 * (u ** 3 - 2 * u * u + u) +
        b[c] * (3 * u * u - 2 * u ** 3) +
        m1 * (u ** 3 - u * u)
      )
    })
  }
  Object.assign(f, { ease, curve })
  f.start = (name) => {
    const T = f.THREE,
      V = (...a) => new T.Vector3(...a),
      p = f.player(),
      w = f.world()
    document.head.append(css)
    for (const x of w.planets.planets) x.sprite.layers.set(31)
    f.name = (on) =>
      f.backdrop.mesh?.traverse((o) => {
        if (o.material) o.material.visible = on
      })
    f.name(false)
    const rocks = f.rocks
    /** Parks every asteroid far away, except where a shot wants one. */
    f.clearRocks = () => {
      for (const r of rocks) {
        r.far ??= r.r
        r.r = 4000
      }
    }
    f.rock = (i, at, scale, spin = 0.4) => {
      const r = rocks[i]
      r.u.set(1, 0, 0)
      r.v.set(0, 1, 0)
      r.r = 0
      r.angularSpeed = 0
      r.scale = scale
      r.spinSpeed = spin
      r.u.copy(at)
      r.r = 1
      r.phase = 0
      r.v.set(0, 0, 0)
    }
    f.t = 0
    const shot = f.shots[name]({ T, V, p, w, f, rocks })
    f.shot = shot
    f.film = 0
    // One step of the film: the world advances by its own rate.
    f.step = (dt) => {
      const r = shot.rate?.(f.film) ?? 1
      f.film += dt
      window.__clock.step(dt * r * 1000)
      return window.__clock.settle()
    }
    f.before = (dt, player) => {
      f.t += dt
      shot.move?.(f.t, dt, player)
    }
    const m = new T.Matrix4(),
      look = V(),
      up = V()
    f.shoot = (dt, camera, player) => {
      const c = shot.camera?.(f.t, player, dt)
      if (!c) return
      camera.position.set(...c.at)
      look.set(...c.look)
      up.copy(c.up ?? { x: 0, y: 1, z: 0 })
      // Depth of field: every picture is taken from another point of a round lens, always aimed at the plane in focus.
      if (c.aperture && f.lens) {
        const dir = look.clone().sub(camera.position).normalize(),
          target = camera.position.clone().addScaledVector(dir, c.focus),
          x = dir.clone().cross(up).normalize(),
          y = x.clone().cross(dir)
        camera.position
          .addScaledVector(x, f.lens.x * c.aperture)
          .addScaledVector(y, f.lens.y * c.aperture)
        look.copy(target)
      }
      m.lookAt(camera.position, look, up)
      camera.quaternion.setFromRotationMatrix(m)
      if (c.roll) camera.rotateZ(c.roll)
      if (c.fov) {
        camera.fov = c.fov
        if (c.view) {
          camera.aspect = c.view[0] / c.view[1]
          camera.setViewOffset(...c.view)
        }
        camera.updateProjectionMatrix()
      }
    }
  }
  f.shots ??= {}
})()
