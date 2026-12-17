'use client'

import { useHud } from '@/lib/hooks/cockpit-store'
import { useT } from '@/lib/i18n'

export default function DeathOverlay() {
  const phase = useHud((s) => s.phase)
  const t = useT()
  if (phase !== 'dead') return null

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        background:
          'radial-gradient(ellipse at center, rgba(255,20,20,0.18) 0%, rgba(5,6,10,0.72) 60%, rgba(5,6,10,0.92) 100%)',
        animation: 'fade-in 0.25s ease-out both',
      }}
    >
      <div
        style={{
          fontFamily: 'var(--font-display), sans-serif',
          fontSize: 'clamp(28px, 5vw, 60px)',
          color: '#ff5252',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          fontWeight: 900,
        }}
      >
        {t('cockpit.death.title')}
      </div>
      <div
        style={{
          marginTop: 18,
          fontFamily: 'var(--font-mono), monospace',
          fontSize: 'clamp(11px, 1.1vw, 14px)',
          color: '#f2ede3',
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
        }}
      >
        {t('cockpit.death.subtitle')}
      </div>
    </div>
  )
}
