// The shots taken inside the game. Units are the game's: the hole's capture radius is 5, the ship is 6.6 long.
// A shot may set `rate(t)`: how fast the world runs against the film (1 = real time).
;(() => {
  const f = window.__film,
    S = f.shots,
    { curve, ease } = f
  const aboard = (p, at, dir, speed = 0) => {
    p.phase = 'flying'
    p.aboard = true
    p.shattered = p.ejected = false
    p.impactGrace = 0
    p.position.set(...at)
    p.forward
      .set(...dir)
      .setY(0)
      .normalize()
    p.up.set(0, 1, 0)
    p.velocity.copy(p.forward).multiplyScalar(speed)
  }
  const onFoot = (p, at, dir) => {
    aboard(p, at, dir)
    p.aboard = false
    p.shipPosition.set(0, -300, -2000)
    p.anchoredTo = null
  }
  const TAN = (fov) => Math.tan((fov * Math.PI) / 360)
  // The circle every picture of the opening shares: its radius as a part of half the frame's height.
  const RING = 0.62

  // Follows the camera shared with Blender. `birth` is filled by shoot.mjs.
  S.birth = ({ p, f }) => {
    f.clearRocks()
    const b = f.birth
    aboard(p, b.ship.at, b.ship.forward)
    return {
      move: () => {
        p.position.set(...b.ship.at)
        p.velocity.set(0, 0, 0)
      },
      camera: (t) => {
        const x =
          b.frames[
            Math.max(0, Math.min(b.frames.length - 1, Math.round(t * 240)))
          ]
        return { at: x.slice(0, 3), look: x.slice(3, 6), fov: x[6] }
      },
    }
  }

  // The opening: one circle at the centre, one second for each picture; the edit takes what it needs.
  S.circles = ({ p, f, V, w }) => {
    f.clearRocks()
    aboard(p, [0, 0, -114], [0, 0, 1])
    const planet =
      (i, side, fov = 30) =>
      (u) => {
        const x = w.planets.planets[i],
          c = x.group.position,
          r = x.data.radius,
          out = c.clone().setY(0).normalize()
        const d = (r / Math.sin(Math.atan(RING * TAN(fov)))) * (1.03 - 0.06 * u)
        const from = out
          .applyAxisAngle(V(0, 1, 0), side)
          .multiplyScalar(d)
          .add(c)
          .setY(c.y + d * 0.06)
        return { at: from.toArray(), look: c.toArray(), fov }
      }
    const list = [
      (u) => {
        const fov = 24,
          d = (0.62 / (RING * TAN(fov))) * (1.03 - 0.06 * u)
        const o = V(-1.13, 2.3 - 1.54, -2.75).multiplyScalar(1.15)
        return {
          at: [o.x, o.y, -114 + o.z - d],
          look: [o.x, o.y, -114 + o.z],
          fov,
        }
      },
      (u) => {
        const fov = 24,
          d = (0.62 / (RING * TAN(fov))) * (1.03 - 0.06 * u)
        const o = V(1.53, 1.5 - 1.54, -0.78).multiplyScalar(1.15)
        return {
          at: [o.x + d, o.y, -114 + o.z],
          look: [o.x, o.y, -114 + o.z],
          fov,
        }
      },
      planet(0, 0.9),
      planet(1, 0.9),
      planet(2, 0.9),
      planet(3, 0.9),
      planet(4, 0.9),
      (u) => {
        const fov = 30,
          d = (13 / Math.tan(Math.atan(RING * TAN(fov)))) * (1.03 - 0.06 * u)
        return { at: [0, d * 0.05, -d], look: [0, 0, 0], fov }
      },
    ]
    return {
      move: () => {
        p.position.set(0, 0, -114)
        p.velocity.set(0, 0, 0)
      },
      camera: (t) => list[Math.min(list.length - 1, Math.floor(t))](t % 1),
    }
  }

  // The helmet, for the opening.
  S.visor = ({ p, f }) => {
    f.clearRocks()
    onFoot(p, [40, 0, -100], [-0.36, 0, -0.93])
    return {
      move: () => {
        p.position.set(40, 0, -100)
        p.velocity.set(0, 0, 0)
      },
      camera: (t) => {
        const h = f.scene.getObjectByName('Head'),
          q = h.getWorldPosition(new f.THREE.Vector3())
        q.y += 0.2
        const fov = 24,
          d = (0.36 / (RING * TAN(fov))) * (1.03 - 0.06 * t)
        return {
          at: [q.x + p.forward.x * d, q.y + 0.02, q.z + p.forward.z * d],
          look: q.toArray(),
          fov,
        }
      },
    }
  }

  // A small ship in front of the ringed giant, both lit by the disk behind the camera.
  S.giant = ({ p, f, V, w }) => {
    f.clearRocks()
    w.planets.planets[1].orbit.angularSpeed = 0
    const c = w.planets.planets[1].group.position.clone().setY(0),
      out = c.clone().normalize(),
      side = V(0, 1, 0).cross(out)
    aboard(p, [0, 0, 0], [0, 0, 1])
    const at = (t) =>
      c
        .clone()
        .addScaledVector(out, -21)
        .addScaledVector(side, 9 - t * 5.2)
    return {
      keys: ['KeyW'],
      move: (t) => {
        p.position.copy(at(t))
        p.forward.copy(side).negate().addScaledVector(out, -0.16).normalize()
        p.velocity.copy(p.forward).multiplyScalar(6)
      },
      camera: (t) => {
        const q = c
          .clone()
          .addScaledVector(out, -43 + t * 0.9)
          .addScaledVector(side, -4 + t * 1.4)
        q.y = -3.4 + t * 0.5
        const l = c.clone().addScaledVector(side, 1.5 - t * 0.6)
        l.y = 2.2
        return {
          at: q.toArray(),
          look: l.toArray(),
          fov: 40,
          roll: 0.12 - t * 0.02,
        }
      },
    }
  }

  // A speck of a ship crossing the whole hole.
  S.vast = ({ p, f }) => {
    f.clearRocks()
    aboard(p, [0, 0, -70], [1, 0, 0.2])
    return {
      keys: ['KeyW'],
      move: (t) => {
        p.forward.set(1, 0, 0.12).normalize()
        p.position.set(-13 + t * 6.2, 0, -86 + t * 0.8)
        p.velocity.copy(p.forward).multiplyScalar(7)
      },
      camera: (t) => ({
        at: [4 - t * 1.4, 2.2 + t * 0.4, -124 + t * 1.6],
        look: [0, 1.5, 0],
        fov: 26,
        roll: 0.02,
      }),
    }
  }

  // The crash, in front of the hole. The rock waits at 1.0 s of the world's time.
  S.crash = ({ p, f, V }) => {
    f.clearRocks()
    const dir = V(1, 0, 0.1).normalize(),
      start = V(-27, 0, -73),
      v = 26
    aboard(p, start.toArray(), dir.toArray(), v)
    const out = V(0, 1, 0).cross(dir).normalize() // toward +x × up: points at -z, the camera's side
    const hit = start
      .clone()
      .addScaledVector(dir, v * 1.0 + 4.1)
      .addScaledVector(out, -1.2)
    f.rock(0, hit, 2.05, 0.5)
    const cam = V(0, 0, -1),
      eye = hit.clone().addScaledVector(cam, 15).addScaledVector(dir, 0.5)
    eye.y = 0.9
    let world = 0
    return {
      hit,
      keys: ['KeyW'],
      rate: (t) =>
        t < 1.0
          ? 1
          : 1 - 0.87 * ease((t - 1.0) / 0.14) + 0.1 * ease((t - 3) / 1),
      move: (t, dt) => {
        world += dt
        if (p.aboard) p.velocity.copy(dir).multiplyScalar(v)
      },
      camera: () => {
        const a = p.position.clone()
        if (p.ejected) {
          const u = Math.min(1, p.stunElapsed / 1.72)
          a.y += 21.6 * u * (1 - u) ** 2
        }
        const k = ease((world - 1.0) / 0.5),
          l = hit
            .clone()
            .addScaledVector(dir, -2.6 + world * 0.4)
            .setY(0.7)
            .lerp(a, k * 0.8)
        const e = eye
          .clone()
          .addScaledVector(dir, world * 1.4 + k * 2.5)
          .addScaledVector(cam, -world * 1.6 - k * 1.5)
        e.y += k * 1.2
        return { at: e.toArray(), look: l.toArray(), fov: 44, roll: 0.07 }
      },
    }
  }

  // Alone, turning slowly, carried into the shadow: four seconds. `f.film` is the film's own time.
  S.drift = ({ p, f, V }) => {
    f.clearRocks()
    onFoot(p, [0, 0, -58], [0.5, 0, 0.85])
    let begun = false
    return {
      rate: () => 0.26,
      move: () => {
        if (!begun) {
          begun = true
          p.phase = 'stunned'
          p.ejected = false
          p.stunElapsed = 0
          f.astronaut.impact(V(2.4, 3.2, 4.2))
        }
        const t = f.film
        p.position.set(
          -0.9 + 0.8 * ease(t / 4),
          0,
          -58 + t * 1.5 + 48 * ease((t - 0.9) / 3.8)
        )
        p.velocity.set(0, 0, 0)
      },
      camera: () => {
        const t = f.film,
          k = ease((t - 1.0) / 3.6)
        return {
          at: [0.4 - t * 0.07, 1.7 - k * 0.5, -70 + t * 1.0 + 41 * k],
          look: [0, 0.6 + 0.6 * k, 0],
          fov: 36,
          roll: 0.14 - t * 0.04,
        }
      },
    }
  }

  // The last picture: the name that hangs in this sky, bent into an arc by the hole.
  S.name = ({ p, f, w }) => {
    f.clearRocks()
    aboard(p, [0, 0, -300], [0, 0, 1])
    f.name(true)
    w.planets.planets[4].orbit.phase += 2.2
    return {
      move: () => {
        p.position.set(0, 0, -600)
        p.velocity.set(0, 0, 0)
      },
      camera: (t) => ({
        at: [3 - t * 0.7, 7 - t * 0.2, 104 - t * 2.2],
        look: [0, 6.5, 0],
        fov: 40,
        roll: -0.02 + t * 0.006,
      }),
    }
  }
})()
