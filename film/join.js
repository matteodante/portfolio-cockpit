// The passage from the film to the site: one camera, one astronaut. The camera turns around him while the hole leaves the picture;
// what comes in from the other side is the sky of the home page, and he ends in the pose and the place he has there.
;(() => {
  const f = window.__film,
    S = f.shots,
    { ease } = f
  const v = (...a) => new f.THREE.Vector3(...a)
  const pick = (wide, tall) => (innerHeight > innerWidth ? tall : wide)
  const lerp = (a, b, k) => a + (b - a) * k
  const ramp = (t, a, b) => ease((t - a) / (b - a))
  const settle = (t, a, b) => {
    const x = Math.max(0, Math.min(1, (t - a) / (b - a)))
    return 1 - (1 - x) ** 4
  }
  const TURN = -2.75,
    FROM = 3 // radians; the drift is taken up at its third second
  f.OUT = 1.8 // seconds: from here he is where the home page has him
  f.GO = (6 * 60) / 132 // Play
  /** Everything of the sky that still moves after the page is back. `t`: seconds from the start of the drift. */
  f.after = (t) => {
    const s = ramp(t, 0.1, f.OUT),
      late = 1 - settle(t, 1.25, 2.9)
    f.pan = [2.3 * (1 - s) + 0.07 * late, 0.012 * late]
    f.lean = -0.2 * Math.sin(Math.PI * Math.min(1, s)) ** 2
    // The start: he leans in, then he is gone
    const go = Math.max(0, (t - f.GO) / 0.62),
      dash = Math.min(1, go) ** 3,
      coil = Math.sin(
        Math.PI * Math.min(1, Math.max(0, (t - f.GO + 0.22) / 0.44))
      )
    const facing = 1 - ramp(t, 0.55, 2.1)
    f.nudge = [
      -0.16 * late - 1.0 * dash,
      -0.05 * late + 0.5 * dash - 0.05 * coil,
      0.3 * late - 4.5 * dash + 0.16 * coil,
      0.22 * late + 1.0 * facing + 0.5 * dash,
      0.1 * late - 0.5 * facing + 0.8 * dash - 0.06 * coil,
    ]
    f.pan[1] += -0.55 * dash
    // The hole's own reflection leaves the glass with it
    f.glint.value = 1 - ramp(t, 0.7, 1.4)
  }
  S.join = ({ T, p, f }) => {
    f.clearRocks()
    const env = new Map()
    f.scene.traverse((o) => {
      if (o.isMesh && o.material)
        for (const m of [o.material].flat())
          if (m.envMap) env.set(m, m.envMapIntensity)
    })
    const Y = v(0, 1, 0),
      turn = (x, y, z) => v(x, y, z).applyAxisAngle(Y, TURN)
    const exposure = 1.02,
      strength = 0.5
    for (const x of f.world().planets.planets) x.group.visible = false
    f.stage({
      show: [],
      key: 5,
      exposure: 0.85,
      rim: 0.35,
      rimFrom: turn(0, 10, -60).toArray(),
      fill: 0.01,
      bloom: [strength, 0.8, 1],
      size: 4,
    })
    const spawn = f.spawn,
      home = new T.Object3D()
    home.position.copy(spawn).add(v(0, 3, -6))
    home.up.set(0, 1, 0)
    const m = new T.Matrix4().lookAt(
      home.position,
      spawn.clone().add(v(0, 1.2, 0)),
      Y
    )
    home.quaternion.setFromRotationMatrix(m)
    home.updateMatrixWorld()
    const back = home.matrixWorld.clone().invert(),
      E = new T.Euler().setFromQuaternion(home.quaternion, 'YXZ')
    const at = () => f.film
    const where = (t) => turn(0, -0.2, -62 + 46 * ease((t + FROM - 0.2) / 4.6))
    const w = (t) => Math.max(1e-6, ramp(t, 0.3, 1.5)),
      s = (t) => ramp(t, 0.1, f.OUT)
    const site = (f.stageLight = f.light),
      state = (l) => ({
        i: l.intensity,
        c: l.color.clone(),
        p: l.position.clone(),
      })
    f.light = (dt, p, camera) => {
      const k = ramp(at(), 0.4, 1.2),
        all = []
      f.scene.traverse((o) => o.isLight && o !== f.keyLight && all.push(o))
      f.lights.setDiskGlow(0.5, spawn, 1)
      camera.updateMatrixWorld()
      const move = camera.matrixWorld.clone().multiply(back)
      const end = all.map((l) => {
        const x = state(l)
        if (l.isPointLight) x.p.applyMatrix4(move)
        else x.p.transformDirection(move).multiplyScalar(100)
        return x
      })
      const basic = all.map((l) =>
        l.isAmbientLight || l.isHemisphereLight ? l.position.clone() : null
      )
      site(dt, p)
      all.forEach((l, i) => {
        l.intensity = lerp(l.intensity, end[i].i, k)
        l.color.lerp(end[i].c, k)
        if (basic[i]) l.position.copy(basic[i])
        else l.position.lerp(end[i].p, k)
      })
      f.keyLight.intensity = 5 * (1 - k)
      f.renderer.toneMappingExposure = lerp(0.85, exposure, k)
      f.bloom.strength.value = strength * (1 - k)
      for (const [x, e] of env) x.envMapIntensity = lerp(0.1, e, k)
    }
    const dir = turn(0.5, 0, 0.85)
    p.phase = 'flying'
    p.aboard = false
    p.shattered = p.ejected = false
    p.impactGrace = 0
    p.up.set(0, 1, 0)
    p.forward.copy(dir).normalize()
    p.velocity.set(0, 0, 0)
    p.shipPosition.set(0, -300, -2000)
    p.anchoredTo = null
    let begun = false
    f.veil = 1
    const e13 = new T.Euler(),
      q = new T.Quaternion(),
      q13 = new T.Quaternion()
    return {
      rate: (t) => lerp(0.22, 1, ramp(t, 0.5, f.OUT)),
      move: () => {
        const t = at()
        if (!begun) {
          begun = true
          p.phase = 'stunned'
          p.stunElapsed = 0
          f.astronaut.impact(turn(2.4, 3.2, 4.2))
        }
        p.stunElapsed = Math.min(p.stunElapsed, 0.8)
        p.position.copy(where(Math.min(t, 1.2)))
        p.velocity.set(0, 0, 0)
        f.home = w(t)
        f.sky = ramp(t, 0.35, 0.95)
        f.after(t)
      },
      camera: () => {
        // Up and out of the gas, which would pass in front of him. Set here: the game's own step keeps everyone on one plane
        const t = at()
        p.position.y = -0.2 + 60 * ramp(t, 0.55, 1.4)
        const k = ease((t + FROM) / 4.6),
          a = s(t),
          P = p.position.clone().add(v(0, 0.57, 0))
        const eye = turn(0, 0.6 * (1 - k), -80 + 43 * k)
        q13.setFromRotationMatrix(m.lookAt(eye, v(0, 0.15, 0), Y))
        const c = P.clone()
          .setY(0.37)
          .sub(eye)
          .applyQuaternion(q13.clone().invert())
        e13.setFromQuaternion(q13, 'YXZ')
        // Turned to the left all the way: the yaw only grows.
        let yaw = e13.y
        while (yaw > E.y) yaw -= 2 * Math.PI
        const fov = lerp(pick(34, 42), 70, a),
          tan = (d) => Math.tan((d * Math.PI) / 360)
        const roll =
          (0.1 - 0.05 * (t + FROM)) * (1 - a) + 0.2 * Math.sin(Math.PI * a) ** 2
        q.setFromEuler(
          new T.Euler(lerp(e13.x, E.x, a), lerp(yaw, E.y, a), roll, 'YXZ')
        )
        const h = f.middle ?? [1, 0, -2.7],
          S0 = 1 / (-c.z * tan(pick(34, 42))),
          S1 = 1 / (-h[2] * tan(70))
        const size =
            S0 * (S1 / S0) ** a * (1 + 1.2 * Math.sin(Math.PI * a) ** 2),
          z = 1 / (size * tan(fov))
        const x = lerp(c.x * S0, h[0] * S1, a) / size,
          y = lerp(c.y * S0, h[1] * S1, a) / size
        const pos = P.sub(v(x, y, -z).applyQuaternion(q))
        return {
          at: pos.toArray(),
          look: v(0, 0, -1).applyQuaternion(q).add(pos).toArray(),
          up: Y,
          roll,
          fov,
        }
      },
    }
  }
})()
