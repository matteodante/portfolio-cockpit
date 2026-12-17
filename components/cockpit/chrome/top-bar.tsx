'use client'

import Link from 'next/link'
import type { RefObject } from 'react'
import CockpitMenu from '@/components/cockpit/chrome/mobile-actions'
import MusicToggle from '@/components/cockpit/chrome/music-toggle'
import BrandAvatar from '@/components/shared/brand-avatar'
import LanguageSwitcher from '@/components/shared/language-switcher'
import { cvDownloadFilename, cvPdfPath } from '@/lib/constants/site'
import type { CockpitSection } from '@/lib/data/cockpit-sections'
import { useT, useUnlock } from '@/lib/i18n'
import type { Locale } from '@/lib/i18n/config'

type Props = {
  locale: Locale
  muted: boolean
  onToggleMusic: () => void
  onContact: () => void
  onOpenSection: (section: CockpitSection) => void
  onOpenChat: () => void
  onMenuChange: (open: boolean) => void
  onExit?: () => void
  exitButtonRef?: RefObject<HTMLButtonElement | null>
}

export default function TopBar({
  locale,
  muted,
  onToggleMusic,
  onContact,
  onOpenSection,
  onOpenChat,
  onMenuChange,
  onExit,
  exitButtonRef,
}: Props) {
  const t = useT()
  const { unlocked } = useUnlock()
  const identityContent = (
    <>
      <BrandAvatar />
      <span>
        Matteo Dante<small>{t('cockpit.flight.playableCv')}</small>
      </span>
    </>
  )
  return (
    <header className="flight-header">
      {onExit ? (
        <button
          type="button"
          className="flight-identity flight-identity-button"
          onClick={onExit}
          aria-label={t('cockpit.flight.exitToSite')}
        >
          {identityContent}
        </button>
      ) : (
        <Link
          href={`/${locale}`}
          className="flight-identity"
          aria-label={t('cockpit.mobile.backToHome')}
        >
          {identityContent}
        </Link>
      )}
      <nav
        className="flight-header-actions"
        aria-label={t('cockpit.mobile.menu')}
      >
        {onExit && (
          <button
            ref={exitButtonRef}
            type="button"
            className="flight-exit-button"
            onClick={onExit}
          >
            {t('cockpit.flight.exitToSite')}
          </button>
        )}
        <Link
          href={cvPdfPath(locale, unlocked) as `/${string}`}
          download
          onClick={(event) => {
            event.currentTarget.download = cvDownloadFilename()
          }}
          className="flight-desktop-link"
        >
          {t('cockpit.mobile.downloadCv')}
        </Link>
        <button
          type="button"
          className="flight-desktop-link"
          onClick={onContact}
        >
          {t('cockpit.mobile.contact')}
        </button>
        <div className="flight-desktop-language">
          <LanguageSwitcher locale={locale} cockpit={!onExit} />
        </div>
        <MusicToggle
          muted={muted}
          onToggle={onToggleMusic}
          ariaLabel={t(
            muted ? 'cockpit.audio.toggleOff' : 'cockpit.audio.toggleOn'
          )}
        />
        <CockpitMenu
          locale={locale}
          onOpenSection={onOpenSection}
          onOpenChat={onOpenChat}
          onOpenChange={onMenuChange}
          {...(onExit ? { onExit } : {})}
        />
      </nav>
    </header>
  )
}
