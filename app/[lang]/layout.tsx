import type { Metadata, Viewport } from 'next'
import { JetBrains_Mono, Space_Grotesk, Unbounded } from 'next/font/google'
import { notFound } from 'next/navigation'
import MarketingAnalytics from '@/components/analytics/marketing-analytics'
import { validMeasurementId } from '@/lib/analytics/client'
import {
  EMAIL_HREF,
  GITHUB_URL,
  INSTAGRAM_URL,
  LINKEDIN_URL,
  NAME,
} from '@/lib/constants/contact'
import { BASE_URL, SITE_NAME } from '@/lib/constants/site'
import { I18nProvider } from '@/lib/i18n'
import { isValidLocale, type Locale, locales } from '@/lib/i18n/config'
import { getJsonLdGraph } from '@/lib/seo/schemas'
import { HOME_METADATA } from '@/lib/seo/social'
import '@/lib/styles/css/index.css'

const display = Unbounded({
  subsets: ['latin'],
  weight: ['400', '700', '900'],
  variable: '--font-unbounded',
  display: 'swap',
})

const mono = JetBrains_Mono({
  preload: false,
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

const body = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-body',
  display: 'swap',
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>
}): Promise<Metadata> {
  const { lang } = await params
  if (!isValidLocale(lang)) return {}
  const locale = lang as Locale
  const t = HOME_METADATA[locale]

  return {
    metadataBase: new URL(BASE_URL),
    verification: process.env.GOOGLE_SITE_VERIFICATION
      ? { google: process.env.GOOGLE_SITE_VERIFICATION }
      : {},
    title: { default: t.title, template: `%s · ${NAME}` },
    description: t.description,
    applicationName: SITE_NAME,
    authors: [{ name: NAME, url: BASE_URL }],
    creator: NAME,
    publisher: NAME,
    category: 'technology',
    formatDetection: {
      email: false,
      address: false,
      telephone: false,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1,
      },
    },
  }
}

export const viewport: Viewport = {
  themeColor: '#05060a',
  colorScheme: 'dark',
  viewportFit: 'cover',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
}

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }))
}

type LayoutProps = {
  children: React.ReactNode
  params: Promise<{ lang: string }>
}

export default async function RootLayout({ children, params }: LayoutProps) {
  const { lang } = await params

  if (!isValidLocale(lang)) notFound()

  const locale = lang as Locale
  const jsonLd = getJsonLdGraph(locale)
  const className = `${display.variable} ${mono.variable} ${body.variable}`

  return (
    <html
      lang={lang}
      dir="ltr"
      data-theme="cockpit"
      className={className}
      suppressHydrationWarning
    >
      <head>
        <link rel="describedby" href="/llms.txt" type="text/plain" />
        <link rel="me" href={GITHUB_URL} />
        <link rel="me" href={LINKEDIN_URL} />
        <link rel="me" href={INSTAGRAM_URL} />
        <link rel="me" href={EMAIL_HREF} />
        <script
          type="application/ld+json"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD requires raw <script> injection (Next.js docs pattern)
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
      </head>
      <body
        style={{
          background: '#05060a',
          color: '#f2ede3',
          margin: 0,
        }}
      >
        <I18nProvider key={locale} locale={locale}>
          {children}
        </I18nProvider>
        <MarketingAnalytics
          id={validMeasurementId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID)}
          locale={locale}
        />
      </body>
    </html>
  )
}
