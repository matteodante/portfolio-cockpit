'use client'

import { useSyncExternalStore } from 'react'
import MiniRadar from '@/components/cockpit/chrome/mini-radar'
import { MOBILE_BREAKPOINT } from '@/lib/constants/breakpoints'
import { useHud } from '@/lib/hooks/cockpit-store'
import {
  createMediaQueryStore,
  mobileQueryStore,
} from '@/lib/hooks/use-is-mobile'
import { type TranslationKey, useT } from '@/lib/i18n'
import type { PlayerPhase } from '@/lib/types/player'

const PHASE_KEYS: Record<PlayerPhase, TranslationKey> = {
  flying: 'cockpit.flight.freeFlight',
  landed: 'cockpit.hud.phaseLanded',
  transitioning: 'cockpit.hud.phaseTransitioning',
  stunned: 'cockpit.hud.phaseStunned',
  dead: 'cockpit.hud.phaseDead',
}

// Match cockpit.css breakpoints so hidden mobile radar/coords/telemetry
// unmount instead of re-rendering on every HUD tick.
const hiddenTelemetryQuery = createMediaQueryStore(
  `(max-height: 500px) and (max-width: ${MOBILE_BREAKPOINT - 1}px), (max-height: 500px) and (pointer: coarse)`
)

function PhaseReadout() {
  const t = useT()
  const phase = useHud((s) => s.phase)
  return <span>{t(PHASE_KEYS[phase])}</span>
}

function SpeedReadout() {
  const t = useT()
  const speed = useHud((s) => s.speed)
  return (
    <div className="flight-speed">
      <strong>{speed.toFixed(1)}</strong>
      <small>{t('cockpit.flight.speed')}</small>
    </div>
  )
}

function CoordsReadout() {
  const coords = useHud((s) => s.coords)
  return (
    <div className="flight-coords">
      X {coords[0].toFixed(1)} <span>/</span> Z {coords[1].toFixed(1)}
    </div>
  )
}

export default function LeftConsole() {
  const hidden = useSyncExternalStore(
    hiddenTelemetryQuery.subscribe,
    hiddenTelemetryQuery.getSnapshot,
    hiddenTelemetryQuery.getServerSnapshot
  )
  const compact = useSyncExternalStore(
    mobileQueryStore.subscribe,
    mobileQueryStore.getSnapshot,
    mobileQueryStore.getServerSnapshot
  )
  if (hidden) return null
  return (
    <div className="flight-telemetry">
      {!compact && <MiniRadar />}
      <div className="flight-readout">
        <PhaseReadout />
        <SpeedReadout />
        {!compact && <CoordsReadout />}
      </div>
    </div>
  )
}
