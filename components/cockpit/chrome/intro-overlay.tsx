'use client'

import Link from 'next/link'
import CvAccess from '@/components/cockpit/chrome/cv-access'
import BrandAvatar from '@/components/shared/brand-avatar'
import LanguageSwitcher from '@/components/shared/language-switcher'
import { cvDownloadFilename, cvPdfPath } from '@/lib/constants/site'
import { useT, useUnlock } from '@/lib/i18n'
import type { Locale } from '@/lib/i18n/config'

type IntroOverlayProps = {
  locale: Locale
  onStart: () => void
}

export default function IntroOverlay({ locale, onStart }: IntroOverlayProps) {
  const t = useT()
  const { unlocked } = useUnlock()
  return (
    <div className="cockpit-intro">
      <header className="cockpit-intro-header">
        <Link
          href={`/${locale}`}
          className="cockpit-brand"
          aria-label={t('cockpit.mobile.backToHome')}
        >
          <BrandAvatar />
          <span>Matteo Dante</span>
        </Link>
        <LanguageSwitcher locale={locale} cockpit />
      </header>
      <div className="cockpit-intro-copy">
        <h1>{t('cockpit.intro.subtitle')}</h1>
        <CvAccess />
        <div className="cockpit-intro-actions">
          <button type="button" className="brand-button" onClick={onStart}>
            {t('cockpit.intro.start')}
          </button>
          <Link
            className="brand-button"
            data-variant="secondary"
            prefetch={false}
            href={cvPdfPath(locale, unlocked) as `/${string}`}
            download
            onClick={(event) => {
              event.currentTarget.download = cvDownloadFilename()
            }}
          >
            {t('cockpit.actions.downloadCv')}
          </Link>
        </div>
      </div>
    </div>
  )
}
