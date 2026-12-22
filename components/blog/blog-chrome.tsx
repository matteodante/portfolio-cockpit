import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { makeT } from '@/components/landing/i18n'
import BrandAvatar from '@/components/shared/brand-avatar'
import type { ArticleSummary } from '@/lib/blog/source'
import { NAME } from '@/lib/constants/contact'

// The blog is in English only (owner's decision, 2026-10-16): it lives under /en, and /it/blog redirects there.

export const BLOG_PATH = '/en/blog' as Route
export const articlePath = (slug: string) => `/en/blog/${slug}` as Route
/** The RSS feed (app/feed.xml/route.ts): a file, not a page, so it is linked with a plain anchor. */
export const FEED_PATH = '/feed.xml'

export const BLOG_COPY = {
  title: 'Articles',
  lead: 'I went looking for a free video editor, took my first app to the gym and put a black hole on my CV. Here’s how that happened.',
  metaTitle: `Articles · ${NAME}`,
  metaDescription:
    'Personal stories by Matteo Dante about flying drones, revisiting a childhood game and writing the apps he wanted to use.',
  empty: 'No articles yet.',
  back: 'All articles',
  source: 'Article on GitHub',
  feed: 'RSS feed',
  byline: 'Written by Matteo Dante',
  backNav: 'Articles navigation',
  minutes: (n: number) => `${n}-minute read`,
} as const

const t = makeT('en')

export function BlogHeader() {
  return (
    <>
      <Link className="landing-skip" href="#main-content">
        {t('home.skip')}
      </Link>
      <header className="landing-header">
        <Link className="landing-brand" href="/en" aria-label={NAME}>
          <BrandAvatar />
          <span>{NAME}</span>
        </Link>
        <nav
          className="landing-header-links"
          aria-label={t('home.header.label')}
        >
          <Link
            className="landing-work-link landing-blog-link blog-nav-current"
            href={BLOG_PATH}
            aria-current="page"
          >
            {t('home.nav.blog')}
          </Link>
        </nav>
      </header>
    </>
  )
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeZone: 'UTC',
})

export function ArticleMeta({ article }: { article: ArticleSummary }) {
  return (
    <p className="blog-meta">
      <time dateTime={article.date}>
        {DATE_FORMAT.format(new Date(`${article.date}T00:00:00Z`))}
      </time>
      <span>{BLOG_COPY.minutes(article.minutes)}</span>
    </p>
  )
}

/** The cover in its frame. The image drifts a little inside the frame as the page scrolls (CSS only). */
export function ArticleCover({
  article,
  sizes,
  priority = false,
}: {
  article: ArticleSummary
  sizes: string
  priority?: boolean
}) {
  if (!article.cover) return null
  return (
    <div className="blog-cover">
      <Image
        src={article.cover.src}
        alt={article.cover.alt}
        fill
        sizes={sizes}
        priority={priority}
      />
    </div>
  )
}

export function ArticleByline() {
  return (
    <div className="blog-byline">
      <Image
        className="blog-byline-avatar"
        src="/landing-v2/matteo-avatar-v5.webp"
        alt=""
        width={56}
        height={56}
        sizes="56px"
      />
      <p className="blog-byline-name">{BLOG_COPY.byline}</p>
    </div>
  )
}
