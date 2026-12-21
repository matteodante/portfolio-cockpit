'use client'

import { useHud } from '@/lib/hooks/cockpit-store'
import { useT } from '@/lib/i18n'

export default function ControlsPanel() {
  const t = useT()
  const phase = useHud((s) => s.phase)
  return (
    <section className="flight-legend">
      <h3>{t('cockpit.hud.controls')}</h3>
      <dl className="flight-keyboard-only">
        <div>
          <dt>
            <kbd>W / ↑</kbd>
          </dt>
          <dd>{t('cockpit.controls.accelerate')}</dd>
        </div>
        <div>
          <dt>
            <kbd>A D / ← →</kbd>
          </dt>
          <dd>{t('cockpit.controls.steer')}</dd>
        </div>
        <div>
          <dt>
            <kbd>S / ↓</kbd>
          </dt>
          <dd>{t('cockpit.controls.reverse')}</dd>
        </div>
        <div>
          <dt>
            <kbd>{t('cockpit.controls.rightDrag')}</kbd>
          </dt>
          <dd>{t('cockpit.controls.look')}</dd>
        </div>
        <div>
          <dt>
            <kbd>Q</kbd>
          </dt>
          <dd>{t('cockpit.controls.vehicle')}</dd>
        </div>
        <div>
          <dt>
            <kbd>{t('cockpit.controls.space')}</kbd>
          </dt>
          <dd>
            {t(
              phase === 'landed'
                ? 'cockpit.controls.takeoff'
                : 'cockpit.controls.land'
            )}
          </dd>
        </div>
        <div>
          <dt>
            <kbd>SHIFT</kbd>
          </dt>
          <dd>{t('cockpit.controls.run')}</dd>
        </div>
        <div>
          <dt>
            <kbd>E</kbd>
          </dt>
          <dd>{t('cockpit.controls.dock')}</dd>
        </div>
        <div>
          <dt>
            <kbd>ESC</kbd>
          </dt>
          <dd>{t('cockpit.controls.undock')}</dd>
        </div>
      </dl>
      <p>{t('cockpit.flight.touchInstructions')}</p>
    </section>
  )
}
