import Image from 'next/image'
import Link from 'next/link'
import type { Locale } from '@/lib/i18n/config'

const COPY = {
  it: {
    body: 'Ho costruito questo sito in italiano e inglese. Puoi esplorare i progetti scorrendo la pagina oppure salire a bordo e leggere il mio CV volando da un pianeta all’altro.',
    home: 'Esplora la homepage',
    play: 'Prova il cockpit 3D',
    landingAlt:
      'Copertina di matteodante.it con il ritratto di Matteo e i suoi servizi',
    cockpitAlt:
      'Il cockpit di Matteo su mobile: astronauta, pianeti e controlli di gioco',
  },
  en: {
    body: 'I built this site in English and Italian. Scroll through my projects or fly from planet to planet to read my CV.',
    home: 'Explore the homepage',
    play: 'Try the 3D cockpit',
    landingAlt:
      'The matteodante.it cover featuring Matteo’s portrait and services',
    cockpitAlt:
      'Matteo’s cockpit on mobile: astronaut, planets and game controls',
  },
} as const

export default function PortfolioEvidence({ locale }: { locale: Locale }) {
  const t = COPY[locale]
  return (
    <article className="website-proof portfolio-proof">
      <div className="portfolio-proof-views">
        <Image
          src={`/landing-v2/portfolio/website-${locale}-v5.webp`}
          alt={t.landingAlt}
          priority
          width={1200}
          height={630}
          sizes="(max-width: 799px) 72vw, 460px"
          quality={90}
        />
        <Image
          src={`/landing-v2/portfolio/cockpit-mobile${locale === 'it' ? '-it' : ''}.jpg`}
          alt={t.cockpitAlt}
          width={390}
          height={844}
          sizes="(max-width: 799px) 22vw, 140px"
          quality={90}
        />
      </div>
      <div>
        <h2>matteodante.it</h2>
        <p>{t.body}</p>
        <div className="portfolio-proof-actions">
          <Link
            className="hero-play"
            href={`/${locale}#play`}
            prefetch={false}
            data-track="project_opened"
            data-placement="service_proof"
            data-project="portfolio_cockpit"
          >
            {t.play}
          </Link>
          <Link
            className="text-link"
            href={`/${locale}`}
            prefetch={false}
            data-track="project_opened"
            data-placement="service_proof"
            data-project="portfolio_website"
          >
            {t.home}
          </Link>
        </div>
      </div>
    </article>
  )
}
