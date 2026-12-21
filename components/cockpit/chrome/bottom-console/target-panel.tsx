'use client'

import { COCKPIT_EVENT_JUMP } from '@/components/cockpit/scene/player/player-events'
import type { CockpitSection } from '@/lib/data/cockpit-sections'
import { useHud } from '@/lib/hooks/cockpit-store'
import { type TranslationKey, useT } from '@/lib/i18n'

export default function TargetPanel({
  near,
  onDock,
}: {
  near: CockpitSection | null
  onDock: () => void
}) {
  const t = useT()
  const phase = useHud((s) => s.phase)
  const ejected = useHud((s) => s.ejected)
  const hitHull = useHud((s) => s.hitHull)
  const canLand = useHud((s) => s.canLand)
  if (phase === 'dead') return null
  if (phase === 'stunned') {
    const impact = hitHull
      ? 'cockpit.flight.hullImpact'
      : 'cockpit.flight.recovering'
    return (
      <div className="flight-target" role="status">
        <strong>{t(ejected ? 'cockpit.flight.ejected' : impact)}</strong>
      </div>
    )
  }
  const approach =
    phase === 'flying' && !canLand
      ? 'cockpit.flight.slowDown'
      : 'cockpit.flight.approaching'
  const landed = phase === 'landed'
  const title = near
    ? t(`${near.i18nKey}.title` as TranslationKey)
    : t('cockpit.flight.explore')
  return (
    <div className="flight-target" data-near={!!near}>
      {near && (
        <span className="flight-target-status">
          {t(landed ? 'cockpit.flight.landed' : approach)}
        </span>
      )}
      <strong>{title}</strong>
      {near ? (
        <div className="flight-target-actions">
          <button type="button" className="brand-button" onClick={onDock}>
            <span className="flight-keyboard-only">
              {t('cockpit.controls.dockBtn')}
            </span>
            <span className="flight-touch-only">
              {t('cockpit.mobile.info')}
            </span>
          </button>
          {(landed || canLand) && (
            <button
              type="button"
              className="flight-takeoff"
              onClick={(event) => {
                if (event.detail > 0) event.currentTarget.blur()
                window.dispatchEvent(new Event(COCKPIT_EVENT_JUMP))
              }}
            >
              {t(landed ? 'cockpit.controls.takeoff' : 'cockpit.controls.land')}
              <kbd className="flight-keyboard-only">
                {t('cockpit.controls.space')}
              </kbd>
            </button>
          )}
        </div>
      ) : (
        <p>
          <span className="flight-keyboard-only">
            {t('cockpit.flight.keyboardHint')}
          </span>
          <span className="flight-touch-only">
            {t('cockpit.flight.touchHint')}
          </span>
        </p>
      )}
    </div>
  )
}
