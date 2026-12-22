import '@/components/landing/play-hero.css'
import Image from 'next/image'
import Link from 'next/link'
import BrandsSection from '@/components/landing/brands-section'
import HeroIdentity from '@/components/landing/hero-identity'
import HomeCockpitHero from '@/components/landing/home-cockpit-hero'
import { makeT } from '@/components/landing/i18n'
import LandingMotion from '@/components/landing/landing-motion'
import ProjectIndex from '@/components/landing/project-index'
import ServicesSection from '@/components/landing/services-section'
import BrandAvatar from '@/components/shared/brand-avatar'
import LanguageSwitcher from '@/components/shared/language-switcher'
import {
  CAL_BOOKING_URL,
  EMAIL_HREF,
  GITHUB_URL,
  LINKEDIN_URL,
  NAME,
} from '@/lib/constants/contact'
import { PRIVACY_PATHS } from '@/lib/constants/site'
import type { Locale } from '@/lib/i18n/config'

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

export function BookingLink({
  label,
  shortLabel,
  compact = false,
}: {
  label: string
  shortLabel?: string
  compact?: boolean
}) {
  const className = compact
    ? 'booking-link booking-link-compact'
    : 'booking-link'
  return (
    <Link
      href={CAL_BOOKING_URL}
      className={className}
      aria-label={label}
      data-track="booking_opened"
    >
      <span className={shortLabel ? 'booking-label-full' : undefined}>
        {label}
      </span>
      {shortLabel && (
        <span className="booking-label-short" aria-hidden="true">
          {shortLabel}
        </span>
      )}
      <Arrow />
    </Link>
  )
}

function NameLines() {
  return (
    <>
      <span className="hero-name-outline">It’s</span>{' '}
      <strong>
        Me<span className="name-period">.</span>
      </strong>
    </>
  )
}

export default function LandingPage({ locale }: { locale: Locale }) {
  const t = makeT(locale)
  const sections = ['play', 'intro', 'work', 'contact', 'brands'].map((id) => ({
    id,
    label: t(`home.nav.${id}`),
  }))

  return (
    <LandingMotion
      className=""
      sections={sections}
      labels={{
        navigation: t('home.nav.label'),
        section: t('home.nav.section'),
        pause: t('home.motion.pause'),
        resume: t('home.motion.resume'),
      }}
    >
      <Link className="landing-skip" href="#intro">
        {t('home.skip')}
      </Link>
      <header className="landing-header landing-header-home">
        <Link className="landing-brand" href={`/${locale}`} aria-label={NAME}>
          <BrandAvatar />
          <span>{NAME}</span>
        </Link>
        <nav
          className="landing-header-links"
          aria-label={t('home.header.label')}
        >
          <Link className="landing-work-link" href="#work">
            {t('home.nav.work')}
          </Link>
          <Link className="landing-work-link" href="#contact">
            {t('home.nav.contact')}
          </Link>
          <Link
            className="landing-work-link landing-blog-link"
            href="/en/blog"
            hrefLang="en"
          >
            {t('home.nav.blog')}
          </Link>
          <LanguageSwitcher locale={locale} />
          <BookingLink
            label={t('home.book')}
            shortLabel={t('home.book.short')}
            compact
          />
        </nav>
      </header>

      <main id="main-content">
        <HomeCockpitHero
          locale={locale}
          copy={{
            titleLine1: t('home.playHero.titleLine1'),
            titleLine2: t('home.playHero.titleLine2'),
            role: t('home.playHero.role'),
            lead: t('home.playHero.lead'),
            cta: t('home.playHero.cta'),
            scroll: t('home.playHero.scroll'),
            exit: t('cockpit.flight.exitToSite'),
          }}
        />

        <section
          id="intro"
          className="hero-scene"
          data-cinema-scene
          aria-labelledby="intro-heading"
        >
          <div className="cinema-stage hero-stage">
            <div className="cinema-world" aria-hidden="true">
              <HeroIdentity />
            </div>
            <div className="hero-shade" aria-hidden="true" />
            <div className="hero-composition">
              <div className="hero-copy">
                <div lang="en" className="hero-title" data-hero-glitch="title">
                  <h2 id="intro-heading" className="hero-name">
                    <NameLines />
                  </h2>
                  <div
                    className="hero-name hero-name-ghost hero-name-echo"
                    aria-hidden="true"
                  >
                    <NameLines />
                  </div>
                  <div
                    className="hero-name hero-name-ghost hero-name-cut"
                    aria-hidden="true"
                  >
                    <NameLines />
                  </div>
                </div>
                <p className="hero-role" data-hero-glitch="copy">
                  {t('home.hero.role')}
                </p>
                <div className="hero-actions">
                  <BookingLink label={t('home.book')} />
                  <Link className="hero-play" href="#play">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="m8 5 11 7-11 7V5Z"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                    {t('home.hero.play')}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="flight-view" data-flight-view aria-hidden="true" />
        <section
          id="work"
          className="flight-stop"
          aria-labelledby="work-heading"
        >
          <div className="flight-opening" data-flight-opening>
            <h2 id="work-heading">
              <span>{t('home.work.first')}</span>{' '}
              <strong>
                {t('home.work.title')}
                <span className="name-period">.</span>
              </strong>
            </h2>
          </div>
          <ProjectIndex locale={locale} />
        </section>

        <section
          id="contact"
          className="flight-stop"
          aria-labelledby="contact-heading"
        >
          <span id="services" aria-hidden="true" />
          <div
            className="contact-landscape"
            data-contact-film
            data-parallax
            aria-hidden="true"
          >
            <Image
              src="/landing-v2/contact-video/lunar-loop-poster.jpg"
              alt=""
              fill
              quality={90}
              sizes="100vw"
            />
            <video
              data-src="/landing-v2/contact-video/lunar-loop.mp4"
              loop
              muted
              playsInline
              preload="none"
              tabIndex={-1}
            />
          </div>
          <div className="flight-panel">
            <div className="contact-composition">
              <div className="contact-main">
                <div>
                  <h2 id="contact-heading">
                    <span>{t('home.contact.line1')}</span>{' '}
                    <strong>
                      {t('home.contact.line2')}
                      <span className="name-period">.</span>
                    </strong>
                  </h2>
                  <p className="section-lead">{t('home.contact.body')}</p>
                  <div className="contact-actions">
                    <BookingLink label={t('home.book')} />
                    <Link
                      className="contact-email"
                      href={EMAIL_HREF}
                      data-track="contact_clicked"
                      data-placement="home_contact"
                    >
                      {t('home.contact.email')}
                    </Link>
                  </div>
                </div>
                <div className="landing-pad" data-landing-pad />
              </div>
              <ServicesSection locale={locale} />
            </div>
          </div>
        </section>

        <div className="landing-end">
          <BrandsSection locale={locale} />
          <div className="contact-footer">
            <div className="contact-socials">
              <Link href={LINKEDIN_URL}>LinkedIn</Link>
              <Link href={GITHUB_URL}>GitHub</Link>
              <Link href="/en/blog" hrefLang="en">
                {t('home.nav.blog')}
              </Link>
              <Link href={PRIVACY_PATHS[locale]}>Privacy</Link>
            </div>
            <Link className="cockpit-invitation" href="#play">
              <span>{t('home.cockpit')}</span>
              <Arrow />
            </Link>
          </div>
        </div>
      </main>
    </LandingMotion>
  )
}
