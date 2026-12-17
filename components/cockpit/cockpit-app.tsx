'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import BottomConsole from '@/components/cockpit/chrome/bottom-console'
import DeathOverlay from '@/components/cockpit/chrome/death-overlay'
import IntroOverlay from '@/components/cockpit/chrome/intro-overlay'
import MobileGameControls from '@/components/cockpit/chrome/mobile-game-controls'
import TopBar from '@/components/cockpit/chrome/top-bar'
import DockOverlay from '@/components/cockpit/dock/dock-overlay'
import { CockpitScene } from '@/components/cockpit/scene/cockpit-scene'
import { EMAIL_HREF } from '@/lib/constants/contact'
import { cvDownloadFilename, cvPdfPath } from '@/lib/constants/site'
import {
  COMM_SECTION,
  type CockpitSection,
  type CockpitSectionId,
  SECTIONS,
} from '@/lib/data/cockpit-sections'
import { useBackgroundMusic } from '@/lib/hooks/use-background-music'
import { useIsMobile } from '@/lib/hooks/use-is-mobile'
import { type TranslationKey, useT, useUnlock } from '@/lib/i18n'
import type { Locale } from '@/lib/i18n/config'

export type CockpitEmbeddedProps = {
  playing: boolean
  inView: boolean
  motionPaused: boolean
  onExit: () => void
  onReady?: () => void
  onUnavailable?: () => void
}

type Props = {
  locale: Locale
  embedded?: CockpitEmbeddedProps
}

const ALL_SECTIONS: readonly CockpitSection[] = [...SECTIONS, COMM_SECTION]

export default function CockpitApp({ locale, embedded }: Props) {
  const t = useT()
  const { unlocked, applyUnlock } = useUnlock()
  const [sceneUnavailable, setSceneUnavailable] = useState(false)
  const [near, setNear] = useState<CockpitSection | null>(null)
  const [docked, setDocked] = useState<CockpitSection | null>(null)
  const [localStarted, setLocalStarted] = useState(false)
  const isMobile = useIsMobile()
  const [menuOpen, setMenuOpen] = useState(false)
  const unlockCheckedRef = useRef(false)
  const exitButtonRef = useRef<HTMLButtonElement | null>(null)
  const contactSection = SECTIONS.find((s) => s.id === 'contact') ?? null

  const isEmbedded = embedded !== undefined
  const embeddedPlaying = embedded?.playing ?? false
  const onEmbeddedExit = embedded?.onExit
  const started = isEmbedded ? embeddedPlaying : localStarted
  const suspended =
    docked !== null ||
    menuOpen ||
    (isEmbedded &&
      !embeddedPlaying &&
      (!embedded.inView || embedded.motionPaused))

  const { muted, toggle: toggleMusic } = useBackgroundMusic(started)

  useEffect(() => {
    if (!isEmbedded) return
    if (!embeddedPlaying) {
      setDocked(null)
      setNear(null)
      setMenuOpen(false)
      return
    }
    requestAnimationFrame(() => {
      exitButtonRef.current?.focus({ preventScroll: true })
    })
  }, [isEmbedded, embeddedPlaying])

  useEffect(() => {
    if (!(isEmbedded && embeddedPlaying)) return
    if (!(unlocked || unlockCheckedRef.current)) {
      unlockCheckedRef.current = true
      void applyUnlock()
    }
  }, [isEmbedded, embeddedPlaying, unlocked, applyUnlock])

  useEffect(() => {
    if (!(docked || (embeddedPlaying && !menuOpen))) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.repeat) return
      if (docked) {
        setDocked(null)
      } else if (embeddedPlaying && !menuOpen) {
        onEmbeddedExit?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [docked, embeddedPlaying, onEmbeddedExit, menuOpen])

  const sectionLabels = useMemo(() => {
    const out = {} as Record<CockpitSectionId, string>
    for (const s of ALL_SECTIONS) {
      out[s.id] = t(`${s.i18nKey}.label` as TranslationKey)
    }
    return out
  }, [t])

  const handleUnavailable = () => {
    setSceneUnavailable(true)
    embedded?.onUnavailable?.()
  }

  if (sceneUnavailable) {
    if (isEmbedded) return null
    return (
      <main className="flight-fallback">
        <h1>{t('cockpit.flight.unavailable')}</h1>
        <p>{t('cockpit.flight.unavailableHint')}</p>
        <div className="flight-fallback-actions">
          <Link
            className="brand-button"
            href={cvPdfPath(locale, unlocked) as `/${string}`}
            download
            onClick={(event) => {
              event.currentTarget.download = cvDownloadFilename()
            }}
          >
            {t('cockpit.mobile.downloadCv')}
          </Link>
          <Link
            className="brand-button"
            data-variant="secondary"
            href={EMAIL_HREF}
          >
            {t('cockpit.mobile.contact')}
          </Link>
        </div>
        <Link className="flight-return" href={`/${locale}`}>
          {t('cockpit.mobile.backToHome')}
        </Link>
      </main>
    )
  }

  return (
    <div
      data-viewport-lock={embeddedPlaying ? '' : undefined}
      style={{
        position: 'relative',
        width: isEmbedded ? '100%' : '100vw',
        height: isEmbedded ? '100%' : '100dvh',
        background: 'var(--color-cockpit-bg)',
        overflow: 'hidden',
      }}
    >
      <CockpitScene
        initialSections={SECTIONS}
        sectionLabels={sectionLabels}
        started={started}
        suspended={suspended}
        onNearChange={setNear}
        onDockRequest={setDocked}
        onUnavailable={handleUnavailable}
        {...(embedded?.onReady ? { onReady: embedded.onReady } : {})}
      />
      {!(isEmbedded || started) && (
        <IntroOverlay locale={locale} onStart={() => setLocalStarted(true)} />
      )}
      {started && (
        <div className="cockpit-hud" inert={docked !== null}>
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
            {...(onEmbeddedExit
              ? { onExit: onEmbeddedExit, exitButtonRef }
              : {})}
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
      {started && <DeathOverlay />}
      <DockOverlay
        section={docked}
        onClose={() => setDocked(null)}
        locale={locale}
      />
    </div>
  )
}
