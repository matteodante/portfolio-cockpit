import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import HomeAssistant from '@/components/landing/home-assistant'
import HomeLoader from '@/components/landing/home-loader'
import { makeT } from '@/components/landing/i18n'
import LandingPage from '@/components/landing/landing-page'
import { BASE_URL, CV_MARKDOWN_PATHS } from '@/lib/constants/site'
import { isValidLocale } from '@/lib/i18n/config'
import { HOME_PATHS, pageMetadata } from '@/lib/seo/page-metadata'
import { getLandingPageSchema } from '@/lib/seo/schemas'
import { HOME_METADATA } from '@/lib/seo/social'
import '@/components/landing/landing.css'

type PageProps = { params: Promise<{ lang: string }> }

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { lang } = await params
  if (!isValidLocale(lang)) return {}
  // Explicit page images take precedence over Next's file-based defaults.
  const metadata = pageMetadata({
    page: 'home',
    locale: lang,
    paths: HOME_PATHS,
    ...HOME_METADATA[lang],
  })
  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      types: { 'text/markdown': `${BASE_URL}${CV_MARKDOWN_PATHS[lang]}` },
    },
  }
}

export default async function Page({ params }: PageProps) {
  const { lang } = await params
  if (!isValidLocale(lang)) notFound()
  const t = makeT(lang)

  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static JSON-LD
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(getLandingPageSchema(lang)).replace(
            /</g,
            '\\u003c'
          ),
        }}
      />
      <HomeLoader
        word={t('home.loader.word')}
        label={t('home.loader.label')}
        skip={t('home.loader.skip')}
      />
      <LandingPage locale={lang} />
      <HomeAssistant key={lang} locale={lang} />
    </>
  )
}
