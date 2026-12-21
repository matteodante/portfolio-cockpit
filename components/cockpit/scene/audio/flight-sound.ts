import type { Vector3 } from 'three/webgpu'
import {
  createCues,
  type SoundPanel,
  WORLDS,
} from '@/components/cockpit/scene/audio/cues'
import { createSynth } from '@/components/cockpit/scene/audio/synth'
import {
  BH_DEATH_RADIUS,
  BH_GRAV_RADIUS,
  LAND_DIST_EXTRA,
  VMAX_FLY,
  VMAX_SHIP,
} from '@/components/cockpit/scene/player/player-constants'
import {
  driveAxis,
  type PlayerInput,
  type PlayerState,
  turnAxis,
} from '@/components/cockpit/scene/player/player-physics'
import type { PlayerPhase } from '@/lib/types/player'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const CHORDS = [146.83, 220, 185, 164.81, 246.94, 220] as const

export function wellPresence(radius: number) {
  return (
    clamp((BH_GRAV_RADIUS - radius) / (BH_GRAV_RADIUS - BH_DEATH_RADIUS)) ** 2.5
  )
}

// Listener faces along the flight heading. Positive pan is screen right.
function bearing(p: PlayerState, source: Vector3, distance: number) {
  const dx = source.x - p.position.x
  const dz = source.z - p.position.z
  return (p.forward.x * dz - p.forward.z * dx) / Math.max(1, distance)
}

export function createFlightSound(ctx: BaseAudioContext) {
  const synth = createSynth(ctx)
  const cue = createCues(synth)
  const bass = synth.loop('sine', 73.42, -0.18)
  const fifth = synth.loop('sine', 110, 0.26)
  const horizon = synth.loop('sine', 54)
  const plasma = synth.loop('noise', 125)
  const resonance = synth.loop('sine', 162)
  const turbine = synth.loop('triangle', 55)
  const harmonic = synth.loop('sine', 165)
  const jet = synth.loop('noise', 800)
  const air = synth.loop('noise', 500)
  const flyby = synth.loop('noise', 300)
  let beat = 0
  let chord = 0
  let nextChord = 0
  let nextLandscape = 0
  let nextMix = 0
  let lastRock = 100
  let lastMix = 0
  let phase: PlayerPhase | undefined
  let lastBurn = 0
  let lastIgnition = -1
  let lastBump = -1
  let step = 0
  let signal: string | null = null
  let panel: SoundPanel = null
  let cutoff = 8500

  function frame(p: PlayerState, input: PlayerInput, rock: Vector3) {
    if (panel || ctx.state !== 'running') return
    const now = ctx.currentTime
    const flying = p.phase === 'flying'
    const walking = p.phase === 'landed'
    const burn = flying ? driveAxis(input) : 0
    const speed = p.velocity.length()
    const planet = p.nearestPlanet
    const id = planet?.data.id
    const surface = id && id !== 'comm' ? WORLDS[id] : WORLDS.about
    const distance = planet
      ? p.position.distanceTo(planet.group.position)
      : Number.POSITIVE_INFINITY
    const altitude = distance - (planet?.data.radius ?? 0)
    const pan = planet ? bearing(p, planet.group.position, distance) : 0

    // Physics edges are sampled every simulation step, even between mix ticks.
    if (phase !== p.phase) {
      if (!phase || phase === 'dead') {
        synth.world.setTargetAtTime(1, now, 0.025)
        cue.start()
      } else if (p.phase === 'transitioning') {
        if (p.transitionTarget === 'landed') cue.descend()
        else cue.lift()
      } else if (walking) cue.foot(surface, 0, true)
      else if (p.phase === 'dead') {
        cue.capture()
        // Leave a beat of silence between horizon capture and respawn.
        synth.world.setTargetAtTime(0, now + 1.15, 0.14)
        nextChord = 0
      } else if (p.phase === 'stunned') {
        const material = p.hitHull ? 'hull' : 'rock'
        cue.impact(p.ejected ? 'glass' : material, p.impact.length())
        beat = 0.31
      } else if (phase === 'stunned') cue.recover()
      phase = p.phase
      nextMix = 0
      if (walking) {
        step = 0
        nextLandscape = now + 0.52
      }
    }
    if (p.phase === 'stunned' && p.stunElapsed >= beat) {
      cue.heartbeat()
      beat += 0.64
    }
    if (flying && p.hullImpulse > 0.95 && now - lastBump > 0.24) {
      cue.impact('hull', p.hullImpulse)
      lastBump = now
    }
    if (walking && Math.floor(p.stride / Math.PI) !== step) {
      step = Math.floor(p.stride / Math.PI)
      cue.foot(surface, step % 2 ? 1 : -1)
    }
    const direction = Math.sign(burn)
    if (direction !== lastBurn) {
      if (direction && now - lastIgnition > 0.42) {
        cue.thrust(burn < 0)
        lastIgnition = now
      }
      lastBurn = direction
      nextMix = 0
    }
    if (flying && id && altitude <= LAND_DIST_EXTRA && id !== signal) {
      cue.beacon(surface.note, pan)
      signal = id
    } else if (altitude > LAND_DIST_EXTRA + 3) signal = null

    if (now < nextMix) return
    nextMix = now + 1 / 30
    const alive = p.phase !== 'dead'
    const radius = p.position.length()
    const gravity = flying || p.phase === 'stunned' ? wellPresence(radius) : 0
    const proximity = alive ? clamp(1 - altitude / 32) ** 2 : 0
    const pulse = Math.sin(now * 0.47)
    const breath = (1 + Math.sin(now * 1.65)) * 0.5
    const deafened =
      p.phase === 'stunned' && p.stunElapsed > (p.ejected ? 0.36 : 0.19)
    const normal = p.aboard ? 4400 : 8500
    const target = deafened ? 620 : normal
    if (target !== cutoff) {
      synth.filter.setTargetAtTime(target, now, 0.085)
      cutoff = target
    }
    if (walking && id && now >= nextLandscape) {
      cue.landscape(id)
      nextLandscape = now + 7 + Math.random() * 5
    }

    // An open fifth, a slow detuned pair and a melody with room between notes.
    // Gravity bends the bass down, the nearest planet colors the next phrase.
    bass(alive ? 0.021 + 0.005 * pulse : 0, 73.42 - gravity * 17, 0.4)
    fifth(alive ? 0.014 - 0.003 * pulse : 0, 110 + 0.3 * pulse, 0.45)
    // Sonify the disk through the suit. Incommensurate slow swells keep
    // the bass moving. A soft partial carries the sound on small speakers.
    if (gravity > 0) {
      const swell = Math.sin(now * 1.67 + 0.63 * Math.sin(now * 0.71))
      const tide = 0.82 + 0.11 * swell + 0.07 * Math.sin(now * 3.13)
      const pitch = 58 - gravity * 13 + 0.65 * swell
      const level = gravity * tide
      const side =
        (p.forward.z * p.position.x - p.forward.x * p.position.z) /
        Math.max(radius, 1)
      horizon(0.048 * level, pitch, 0.18)
      resonance(0.009 * level, pitch * 3.018, 0.22, side * 0.16)
      plasma(0.32 * level, pitch * (2.1 + 0.24 * swell), 0.18, side * 0.4)
    } else {
      horizon(0, 54, 0.16)
      resonance(0, 162, 0.16)
      plasma(0, 125, 0.16)
    }
    if (alive && now >= nextChord) {
      const root =
        proximity > 0.35 ? surface.note / 2 : CHORDS[chord % CHORDS.length]!
      const side = chord % 2 ? 0.5 : -0.5
      synth.play(root, 0.024, 9.5, { attack: 2.9, pan: side, room: true })
      synth.play(root * 1.004, 0.021, 10.1, {
        attack: 3.2,
        pan: -side,
        room: true,
      })
      synth.play(root * (chord % 3 ? 2 : 3), 0.012, 5.4, {
        attack: 0.16,
        delay: 1.4 + Math.random() * 1.6,
        pan: side,
        room: true,
      })
      chord++
      nextChord = now + 4.7 + Math.random() * 2
    }

    const steer = turnAxis(input)
    const ratio = flying ? clamp(speed / (p.aboard ? VMAX_SHIP : VMAX_FLY)) : 0
    const load = Math.abs(burn)
    const braking = burn * p.velocity.dot(p.forward) < 0
    const rpm = 49 + 64 * ratio + 16 * load + 1.2 * pulse
    const motor = flying && p.aboard ? 0.019 + 0.036 * load + 0.016 * ratio : 0
    turbine(motor, rpm, 0.12)
    harmonic(motor * 0.23, rpm * 3.012, 0.16, steer * 0.26)
    const flutter =
      1 + 0.052 * Math.sin(now * 37) + 0.073 * Math.sin(now * 13.7)
    const thrust =
      (0.11 * load + 0.052 * ratio + 0.044 * Math.abs(steer)) * flutter
    const nozzle = (p.aboard ? 275 : 570) + 452 * ratio + (burn < 0 ? 285 : 0)
    jet(
      flying ? thrust : 0,
      braking ? 1100 : nozzle,
      load ? 0.058 : 0.1,
      -steer * 0.42
    )
    const suit = !p.aboard && alive ? 0.008 + 0.028 * breath ** 3 : 0
    air(
      suit + 0.072 * proximity,
      570 + proximity * (surface.grit * 0.52 - 380) - 330 * gravity,
      0.28,
      pan * proximity * 0.55
    )

    const range = flying ? p.position.distanceTo(rock) : 100
    const closing = (lastRock - range) / Math.max(0.01, now - lastMix)
    const pass = clamp(1 - range / 17) ** 2
    flyby(
      0.29 * pass,
      320 + 830 * clamp(0.5 + closing / 64),
      0.055,
      pass ? bearing(p, rock, range) * 0.68 : 0
    )
    lastRock = range
    lastMix = now
  }

  return {
    frame,
    hatch(enter: boolean) {
      if (!panel && ctx.state === 'running') cue.hatch(enter)
    },
    setPanel(next: SoundPanel) {
      if (next === panel) return
      panel = next
      synth.world.setTargetAtTime(
        panel || phase === 'dead' ? 0 : 1,
        ctx.currentTime,
        0.043
      )
      cue.panel(panel)
      nextMix = 0
    },
    silence: synth.silence,
  }
}

export type FlightSound = ReturnType<typeof createFlightSound>
