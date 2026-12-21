'use client'

import TargetPanel from '@/components/cockpit/chrome/bottom-console/target-panel'
import LeftConsole from '@/components/cockpit/chrome/left-console'
import { COCKPIT_EVENT_VEHICLE } from '@/components/cockpit/scene/player/player-events'
import type { CockpitSection } from '@/lib/data/cockpit-sections'
import { useHud } from '@/lib/hooks/cockpit-store'
import { useT } from '@/lib/i18n'

type Props = {
  near: CockpitSection | null
  onDock: () => void
  onOpenComm: () => void
}

function ShipBearingArrow() {
  const bearing = useHud((s) => s.shipBearing)
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      style={{ transform: `rotate(${bearing}deg)` }}
    >
      <path d="M12 2 21 21 12 17 3 21Z" />
    </svg>
  )
}

function ShipDistanceLabel() {
  const t = useT()
  const distance = useHud((s) => s.shipDistance)
  return `${t('cockpit.flight.ship')} · ${distance} m`
}

function ShipLocator() {
  return (
    <div className="flight-vehicle flight-locator">
      <ShipBearingArrow />
      <ShipDistanceLabel />
    </div>
  )
}

function VehicleStatus() {
  const t = useT()
  const vehicle = useHud((s) => (s.phase === 'flying' ? s.vehicle : null))
  if (vehicle === 'away') return <ShipLocator />
  if (vehicle !== 'ship') return null
  return (
    <button
      type="button"
      className="flight-vehicle"
      onClick={(event) => {
        window.dispatchEvent(new Event(COCKPIT_EVENT_VEHICLE))
        if (event.detail > 0) event.currentTarget.blur()
      }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden="true"
      >
        <path d="M12 2c-2.5 2-4 5-4 9l-4 4v4l5-2h6l5 2v-4l-4-4c0-4-1.5-7-4-9Z M10 19v3m4-3v3" />
        <circle cx="12" cy="10" r="1.5" />
      </svg>
      {t('cockpit.flight.exitShip')}
      <kbd className="flight-keyboard-only">Q</kbd>
    </button>
  )
}

export default function BottomConsole({ near, onDock, onOpenComm }: Props) {
  const t = useT()
  return (
    <>
      <VehicleStatus />
      <div className="flight-bottom">
        <LeftConsole />
        <TargetPanel near={near} onDock={onDock} />
        <div className="flight-chat-action">
          <button
            type="button"
            className="flight-chat-button"
            aria-label={t('cockpit.controls.openAiBtn')}
            onClick={onOpenComm}
          >
            <span className="flight-keyboard-only">
              {t('cockpit.controls.openAiBtn')}
            </span>
            <span className="flight-touch-only">
              {t('cockpit.dock.nav.comm')}
            </span>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M4 12h15m-6-6 6 6-6 6" />
            </svg>
          </button>
          <span className="flight-keyboard-only flight-menu-hint">
            {t('cockpit.flight.menuHint')}
          </span>
        </div>
      </div>
    </>
  )
}
