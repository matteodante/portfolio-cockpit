import Link from 'next/link'
import { makeT } from '@/components/landing/i18n'
import type { Locale } from '@/lib/i18n/config'
import { MARKETING_PAGES } from '@/lib/seo/marketing-pages'

const SERVICE_PAGE = { web: 'websites', app: 'apps', ai: 'ai' } as const

function Arrow() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 12h14m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function ServicesSection({ locale }: { locale: Locale }) {
  const t = makeT(locale)
  return (
    <nav className="service-list" aria-label={t('home.nav.services')}>
      {(['web', 'app', 'ai'] as const).map((id) => (
        <Link
          key={id}
          href={MARKETING_PAGES[SERVICE_PAGE[id]].paths[locale]}
          data-track="service_opened"
          data-placement="services"
          data-service={id}
        >
          {t(`home.services.${id}.title`)}
          <Arrow />
        </Link>
      ))}
    </nav>
  )
}
