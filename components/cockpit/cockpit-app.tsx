'use client'

import '@/components/cockpit/cockpit.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import BottomConsole from '@/components/cockpit/chrome/bottom-console'
import DeathOverlay from '@/components/cockpit/chrome/death-overlay'
import MobileGameControls from '@/components/cockpit/chrome/mobile-game-controls'
import TopBar from '@/components/cockpit/chrome/top-bar'
import DockOverlay from '@/components/cockpit/dock/dock-overlay'
import type { FlightLoadStage } from '@/components/cockpit/scene/build-world'
import { CockpitScene } from '@/components/cockpit/scene/cockpit-scene'
import {
  COMM_SECTION,
  type CockpitSection,
  type CockpitSectionId,
  SECTIONS,
} from '@/lib/data/cockpit-sections'
import { useCockpitAudio } from '@/lib/hooks/use-cockpit-audio'
import { useIsMobile } from '@/lib/hooks/use-is-mobile'
import { type TranslationKey, useT } from '@/lib/i18n'
import type { Locale } from '@/lib/i18n/config'

type Props = {
  locale: Locale
  playing: boolean
  inView: boolean
  motionPaused: boolean
  flightReady: boolean
  onExit: () => void
  onLoading: (stage: FlightLoadStage) => void
  onReady: (flight: boolean) => void
  onUnavailable: () => void
}

const ALL_SECTIONS: readonly CockpitSection[] = [...SECTIONS, COMM_SECTION]

export default function CockpitApp({
  locale,
  playing: started,
  inView,
  motionPaused,
  flightReady,
  onExit,
  onLoading,
  onReady,
  onUnavailable,
}: Props) {
  const t = useT()
  const [near, setNear] = useState<CockpitSection | null>(null)
  const [docked, setDocked] = useState<CockpitSection | null>(null)
  const isMobile = useIsMobile()
  const [menuOpen, setMenuOpen] = useState(false)
  const gameRef = useRef<HTMLElement>(null)
  const contactSection = SECTIONS.find((s) => s.id === 'contact') ?? null

  const suspended =
    docked !== null || menuOpen || (!started && (!inView || motionPaused))

  const active = started && flightReady

  const {
    muted,
    toggle: toggleMusic,
    sound,
  } = useCockpitAudio(active, docked?.id ?? (menuOpen ? 'menu' : null))

  useEffect(() => {
    if (!active) {
      setDocked(null)
      setNear(null)
      setMenuOpen(false)
      return
    }
    // Space belongs to flight until the user tabs to a control.
    gameRef.current?.focus({ preventScroll: true })
  }, [active])

  useEffect(() => {
    if (docked || !active || menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.repeat) return
      onExit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [docked, active, onExit, menuOpen])

  const sectionLabels = useMemo(() => {
    const out = {} as Record<CockpitSectionId, string>
    for (const s of ALL_SECTIONS) {
      out[s.id] = t(`${s.i18nKey}.label` as TranslationKey)
    }
    return out
  }, [t])

  return (
    <section
      ref={gameRef}
      aria-label={active ? t('cockpit.flight.playableCv') : undefined}
      tabIndex={active ? -1 : undefined}
      inert={!active}
      data-viewport-lock={active ? '' : undefined}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      <CockpitScene
        sound={sound}
        initialSections={SECTIONS}
        sectionLabels={sectionLabels}
        started={started}
        suspended={suspended}
        onNearChange={setNear}
        onDockRequest={setDocked}
        onUnavailable={onUnavailable}
        onLoading={onLoading}
        onReady={onReady}
      />
      {active && (
        <div className="cockpit-hud">
          <TopBar
            locale={locale}
            muted={muted}
            onToggleMusic={toggleMusic}
            onContact={() => {
              if (contactSection) setDocked(contactSection)
            }}
            onOpenChat={() => setDocked(COMM_SECTION)}
            onOpenSection={setDocked}
            onMenuChange={setMenuOpen}
            onExit={onExit}
          />
          <BottomConsole
            near={near}
            onDock={() => {
              if (near) setDocked(near)
            }}
            onOpenComm={() => setDocked(COMM_SECTION)}
          />
          {isMobile && !docked && !menuOpen && <MobileGameControls />}
        </div>
      )}
      {active && <DeathOverlay />}
      {active && docked && (
        <DockOverlay
          section={docked}
          sections={ALL_SECTIONS}
          onNavigate={setDocked}
          onExit={onExit}
          onClose={() => setDocked(null)}
          locale={locale}
        />
      )}
    </section>
  )
}
