import Link from 'next/link'
import { useEffect, useState } from 'react'
import DockIcon from '@/components/cockpit/dock/dock-icon'
import {
  CAL_BOOKING_URL,
  EMAIL,
  EMAIL_HREF,
  GITHUB_DISPLAY,
  GITHUB_URL,
  LINKEDIN_DISPLAY,
  LINKEDIN_URL,
} from '@/lib/constants/contact'
import { useI18n } from '@/lib/i18n'

export default function ContactSection({
  onExit,
}: {
  onExit: (() => void) | undefined
}) {
  const { t, locale } = useI18n()
  const [copy, setCopy] = useState<'ready' | 'copied' | 'failed'>('ready')
  useEffect(() => {
    if (copy === 'ready') return
    const timeout = setTimeout(() => setCopy('ready'), 2600)
    return () => clearTimeout(timeout)
  }, [copy])

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(EMAIL)
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }
  return (
    <div className="dock-contact">
      <p className="dock-lead">{t('contact.cta')}</p>
      <div className="dock-email">
        <Link href={EMAIL_HREF}>{EMAIL}</Link>
        <button
          type="button"
          onClick={copyEmail}
          aria-label={t('cockpit.dock.copy')}
          title={t('cockpit.dock.copy')}
        >
          <DockIcon name={copy === 'copied' ? 'check' : 'copy'} />
        </button>
      </div>
      <div className="dock-copy-status" role="status">
        {copy === 'ready' ? '' : t(`cockpit.dock.${copy}`)}
      </div>
      <div className="dock-actions">
        <Link className="brand-button" href={EMAIL_HREF}>
          {t('cockpit.dock.email')} <DockIcon name="mail" />
        </Link>
        <Link
          className="brand-button"
          data-variant="secondary"
          target="_blank"
          rel="noopener noreferrer"
          href={CAL_BOOKING_URL}
        >
          {t('cockpit.dock.book')} <DockIcon name="calendar" />
        </Link>
      </div>
      <div className="dock-profiles">
        <Link href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer">
          {t('contact.linkedin')} <span>{LINKEDIN_DISPLAY}</span>
          <DockIcon name="arrow" />
        </Link>
        <Link href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
          {t('contact.github')} <span>{GITHUB_DISPLAY}</span>
          <DockIcon name="arrow" />
        </Link>
        {onExit ? (
          <button type="button" onClick={onExit}>
            {t('cockpit.flight.exitToSite')}
            <DockIcon name="next" />
          </button>
        ) : (
          <Link prefetch={false} href={`/${locale}`}>
            {t('cockpit.mobile.backToHome')}
            <DockIcon name="next" />
          </Link>
        )}
      </div>
    </div>
  )
}
