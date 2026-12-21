import { create } from 'zustand'
import type { CockpitSectionId } from '@/lib/data/cockpit-sections'
import type { PlayerPhase } from '@/lib/types/player'

export type { PlayerPhase }

type HudState = {
  speed: number
  coords: readonly [number, number]
  gravity: number
  landed: boolean
  phase: PlayerPhase
  vehicle: null | 'ship' | 'suit' | 'away'
  shipDistance: number
  shipBearing: number
  ejected: boolean
  hitHull: boolean
  canLand: boolean
  nearestId: CockpitSectionId | null
  /** Radians every planet has swept along its orbit, quantized by the
   *  writer. The mini radar rotates its static blip positions by it. */
  orbitAngle: number
}

const initialHud: HudState = {
  speed: 0,
  coords: [0, 0],
  gravity: 0,
  landed: false,
  phase: 'flying',
  vehicle: null,
  shipDistance: 0,
  shipBearing: 0,
  ejected: false,
  hitHull: false,
  canLand: false,
  nearestId: null,
  orbitAngle: 0,
}

// The scene publishes at 10 Hz and on phase/target changes. Each HUD
// component subscribes only to the fields it actually displays.
export const useHud = create<HudState>(() => initialHud)
const fields = Object.keys(initialHud) as (keyof HudState)[]

/** Reuse unchanged coordinates and avoid notifying subscribers on idle ticks. */
export function setHud(patch: Partial<HudState>) {
  const current = useHud.getState()
  let changes: Partial<HudState> | undefined
  for (const key of fields) {
    if (key === 'coords') {
      if (!patch.coords) continue
      const [x, z] = patch.coords
      if (x === current.coords[0] && z === current.coords[1]) continue
      changes ??= {}
      changes.coords = [x + 0, z + 0]
      continue
    }
    const value = patch[key]
    if (value === undefined || value === current[key]) continue
    changes ??= {}
    // Normalize -0 once so the HUD doesn't display a negative zero.
    writeField(changes, key, value === 0 ? 0 : value)
  }
  if (changes) useHud.setState(changes)
}

function writeField<K extends keyof HudState>(
  patch: Partial<HudState>,
  key: K,
  value: HudState[K]
) {
  patch[key] = value
}

export function resetHud() {
  setHud(initialHud)
}
