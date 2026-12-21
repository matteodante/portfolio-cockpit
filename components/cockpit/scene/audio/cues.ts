import type { createSynth } from '@/components/cockpit/scene/audio/synth'
import { WINDSHIELD_TIME } from '@/components/cockpit/scene/player/player-constants'
import type { CockpitSectionId } from '@/lib/data/cockpit-sections'

// Each destination has a note in the same D pentatonic scale, a surface
// resonance and a different band of air/grit under the astronaut's boots.
export const WORLDS = {
  about: { note: 293.66, body: 106, grit: 1650 },
  experience: { note: 220, body: 68, grit: 420 },
  projects: { note: 369.99, body: 87, grit: 2450 },
  skills: { note: 493.88, body: 148, grit: 3250 },
  contact: { note: 329.63, body: 76, grit: 820 },
} as const

export type SoundPanel = CockpitSectionId | 'menu' | null
type Surface = (typeof WORLDS)[keyof typeof WORLDS]

export function createCues({
  play,
}: Pick<ReturnType<typeof createSynth>, 'play'>) {
  function air(
    hz: number,
    to: number,
    gain: number,
    length: number,
    delay = 0,
    pan = 0
  ) {
    play(hz, gain * 0.53, length, { kind: 'noise', to, delay, pan })
  }
  function bell(hz: number, gain: number, delay = 0, pan = 0) {
    play(hz, gain * 0.7, 1.65, { attack: 0.038, delay, pan, room: true })
    play(hz * 2.003, gain * 0.12, 0.64, { delay, pan })
  }
  return {
    start() {
      bell(293.66, 0.07, 0.06, -0.3)
      bell(440, 0.055, 0.22, 0.26)
      bell(659.25, 0.035, 0.48)
    },
    panel(panel: SoundPanel) {
      let hz = 440
      if (panel === 'comm') hz = 587.33
      else if (panel && panel !== 'menu') hz = WORLDS[panel].note
      play(panel ? hz : 554, 0.029, 0.18, { ui: true })
      play(panel ? hz * 1.5 : 440, 0.017, 0.26, { delay: 0.065, ui: true })
    },
    beacon(note: number, pan: number) {
      bell(note, 0.052, 0, pan)
      bell(note * 2, 0.023, 0.14, pan)
    },
    landscape(id: CockpitSectionId) {
      const pan = Math.random() * 1.4 - 0.7
      if (id === 'skills') {
        // The glacial ridges ring like glass under the aurora.
        bell(987.76, 0.023, 0, pan)
        bell(1479.98, 0.014, 0.27, -pan)
      } else if (id === 'projects') {
        for (let i = 0; i < 5; i++) {
          const delay = Math.random() * 1.6
          air(1100 + Math.random() * 2400, 340, 0.12, 0.13, delay, pan)
          play(128, 0.06, 0.3, { delay, to: 46, pan })
        }
      } else if (id === 'experience') {
        play(74, 0.048, 3.8, { kind: 'triangle', to: 36, attack: 0.18, pan })
        play(240, 0.24, 3.6, { kind: 'noise', to: 88, attack: 0.42, pan })
      } else if (id === 'contact') {
        for (const side of [-1, 1])
          play(530, 0.092, 5.2, {
            kind: 'noise',
            to: 1700,
            attack: 1.9,
            delay: side > 0 ? 0.4 : 0,
            pan: side * 0.6,
          })
      } else {
        // A faint double radio return in the quiet of the moon.
        bell(587.33, 0.018, 0, pan)
        bell(587.33, 0.009, 0.45, -pan)
      }
    },
    hatch(enter: boolean) {
      // Pneumatic seal followed by the two bolts meeting the frame.
      air(enter ? 2400 : 640, enter ? 250 : 2900, 0.41, 0.62)
      for (const delay of [0.035, 0.22]) {
        play(enter ? 180 : 260, 0.084, 0.22, {
          to: 55,
          delay,
          kind: 'triangle',
        })
        air(3450, 970, 0.2, 0.09, delay)
      }
      bell(enter ? 329.63 : 220, 0.036, 0.25)
    },
    thrust(reverse: boolean) {
      air(reverse ? 1700 : 970, reverse ? 420 : 1950, 0.15, 0.22)
      play(reverse ? 260 : 86, 0.043, 0.35, { to: reverse ? 76 : 174 })
    },
    lift() {
      air(420, 2300, 0.7, 1.3)
      play(65, 0.082, 1.06, { to: 295, attack: 0.14, kind: 'triangle' })
    },
    descend() {
      play(240, 0.075, 0.8, { to: 66, attack: 0.06 })
      air(1900, 430, 0.29, 0.86)
    },
    foot(surface: Surface, side: number, landing = false) {
      const strength = landing ? 1.9 : 0.86 + Math.random() * 0.24
      const pan = side * 0.18
      const hz = surface.body * (1 + side * 0.04)
      play(hz * 1.6, 0.056 * strength, 0.23, { to: hz * 0.58, pan })
      air(surface.grit, 340, 0.23 * strength, 0.23, 0.012, pan)
      air(650, surface.grit, 0.12 * strength, 0.14, 0.065, pan)
    },
    impact(type: 'rock' | 'hull' | 'glass', force: number) {
      const amount = Math.min(1, 0.16 + force / 23)
      play(153, 0.183 * amount, 0.59, { to: 32, kind: 'triangle' })
      air(1750, 90, 0.67 * amount, 0.54)
      if (type !== 'rock') {
        play(327, 0.062 * amount, 0.81, { room: true, to: 277 })
        play(811, 0.022 * amount, 0.6, { to: 778, pan: 0.38 })
      }
      if (type === 'glass') {
        air(3950, 670, 0.34, 0.68, WINDSHIELD_TIME)
        // A scatter of independently pitched shards, in sync with ejection.
        for (let i = 0; i < 10; i++) {
          const hz = 1020 + Math.random() * 2100
          play(hz, 0.019, 0.17 + Math.random() * 0.31, {
            to: hz * 0.97,
            delay: WINDSHIELD_TIME + i * 0.032,
            pan: Math.random() * 1.8 - 0.9,
            room: true,
          })
        }
      }
    },
    heartbeat() {
      play(94, 0.092, 0.29, { to: 48, attack: 0.028 })
      play(86, 0.064, 0.24, { to: 43, delay: 0.15, attack: 0.026 })
    },
    recover() {
      air(580, 2800, 0.32, 0.76)
      bell(440, 0.044, 0.13)
    },
    capture() {
      play(135, 0.135, 1.82, { to: 25, attack: 0.08, kind: 'triangle' })
      air(3600, 80, 0.42, 1.55)
      play(587.33, 0.032, 1.9, { to: 73.42, room: true })
    },
  }
}
