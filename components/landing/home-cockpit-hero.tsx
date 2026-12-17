'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import {
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { Locale } from '@/lib/i18n/config'

const HomeCockpitStage = dynamic(
  () => import('@/components/landing/home-cockpit-stage'),
  { ssr: false }
)

type HomeCockpitHeroProps = {
  locale: Locale
  copy: {
    titleLine1: string
    titleLine2: string
    role: string
    lead: string
    cta: string
    scroll: string
    exit: string
  }
}

function PlayIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M7 5.5v13l11.5-6.5L7 5.5Z" />
    </svg>
  )
}

function DownArrow({
  className,
  compact = false,
}: {
  className?: string
  compact?: boolean
}) {
  return (
    <svg
      className={className}
      width={compact ? 15 : 16}
      height={compact ? 15 : 22}
      viewBox={compact ? '0 0 16 16' : '0 0 16 22'}
      fill="none"
      aria-hidden="true"
    >
      <path
        d={
          compact ? 'M8 2.5v11m-4.5-4.5L8 13.5l4.5-4.5' : 'M8 2v17m-5-5 5 5 5-5'
        }
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function HomeCockpitHero({
  locale,
  copy,
}: HomeCockpitHeroProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const playLinkRef = useRef<HTMLAnchorElement>(null)
  const playingRef = useRef(false)
  const [mountScene, setMountScene] = useState(false)
  const [stageMounted, setStageMounted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [inView, setInView] = useState(true)
  const [motionPaused, setMotionPaused] = useState(false)
  const [sceneReady, setSceneReady] = useState(false)
  const [sceneUnavailable, setSceneUnavailable] = useState(false)

  useEffect(() => {
    playingRef.current = playing
  }, [playing])

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!reduced.matches) {
      setMountScene(true)
    }
    const onReducedChange = () => {
      if (!reduced.matches) setMountScene(true)
    }
    reduced.addEventListener('change', onReducedChange)
    return () => reduced.removeEventListener('change', onReducedChange)
  }, [])

  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) setInView(entry.isIntersecting)
      },
      { threshold: 0.01 }
    )
    io.observe(el)

    const landingRoot = el.closest('.landing')
    let mo: MutationObserver | null = null
    if (landingRoot) {
      const syncMotion = () => {
        const interactive = landingRoot.hasAttribute('data-interactive')
        const cinema = landingRoot.getAttribute('data-cinema') === 'true'
        setMotionPaused(interactive && !cinema)
      }
      syncMotion()
      mo = new MutationObserver(syncMotion)
      mo.observe(landingRoot, {
        attributes: true,
        attributeFilter: ['data-cinema', 'data-interactive'],
      })
    }

    return () => {
      io.disconnect()
      mo?.disconnect()
    }
  }, [])

  const handleExit = useCallback(() => {
    setPlaying(false)
    requestAnimationFrame(() => {
      playLinkRef.current?.focus({ preventScroll: true })
    })
  }, [])

  useEffect(() => {
    if (!playing || stageMounted) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.repeat) handleExit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playing, stageMounted, handleExit])

  const handlePlayClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (
        sceneUnavailable ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }
      event.preventDefault()
      setMountScene(true)
      setPlaying(true)
    },
    [sceneUnavailable]
  )

  const handleStageMounted = useCallback(() => {
    setStageMounted(true)
  }, [])

  const handleReady = useCallback(() => {
    setSceneReady(true)
  }, [])

  const handleUnavailable = useCallback(() => {
    const wasPlaying = playingRef.current
    setSceneReady(false)
    setStageMounted(false)
    setSceneUnavailable(true)
    setPlaying(false)
    if (wasPlaying) {
      requestAnimationFrame(() => {
        playLinkRef.current?.focus({ preventScroll: true })
      })
    }
  }, [])

  const showLiveScene = sceneReady && !sceneUnavailable

  return (
    <section
      ref={sectionRef}
      id="play"
      className="play-hero"
      aria-labelledby={playing ? undefined : 'play-heading'}
      aria-label={playing ? copy.role : undefined}
      data-playing={playing ? 'true' : 'false'}
      data-scene-ready={showLiveScene ? 'true' : 'false'}
    >
      <div className="play-hero-poster" aria-hidden="true">
        <Image
          src="/landing-v2/astronaut.webp"
          alt=""
          width={480}
          height={600}
          priority
          quality={90}
          sizes="(max-width: 799px) 52vw, 340px"
          className="play-hero-poster-image"
        />
      </div>

      {mountScene && !sceneUnavailable && (
        <div
          className={
            playing
              ? 'play-hero-stage play-hero-stage-active'
              : 'play-hero-stage'
          }
        >
          <HomeCockpitStage
            locale={locale}
            onMounted={handleStageMounted}
            embedded={{
              playing,
              inView,
              motionPaused,
              onExit: handleExit,
              onReady: handleReady,
              onUnavailable: handleUnavailable,
            }}
          />
          {playing && !stageMounted && (
            <div className="play-hero-booting" data-viewport-lock>
              <button
                type="button"
                className="play-hero-booting-exit"
                onClick={handleExit}
              >
                {copy.exit}
              </button>
            </div>
          )}
        </div>
      )}

      {!playing && (
        <>
          <div className="play-hero-scrim" aria-hidden="true" />
          <div className="play-hero-overlay">
            <div className="play-hero-copy">
              <h1 id="play-heading" className="play-hero-title">
                <span className="play-hero-title-outline">
                  {copy.titleLine1}
                </span>{' '}
                <strong className="play-hero-title-solid">
                  {copy.titleLine2}
                  <span className="name-period">.</span>
                </strong>
              </h1>
              <p className="play-hero-role">{copy.role}</p>
              <p className="play-hero-lead">{copy.lead}</p>
              <div className="play-hero-actions">
                <Link
                  ref={playLinkRef}
                  href={`/${locale}/cockpit`}
                  className="play-hero-cta"
                  prefetch={false}
                  onClick={handlePlayClick}
                >
                  <PlayIcon />
                  <span>{copy.cta}</span>
                </Link>
                <Link href="#intro" className="play-hero-scroll-inline">
                  <span>{copy.scroll}</span>
                  <DownArrow compact />
                </Link>
              </div>
            </div>
            <Link href="#intro" className="play-hero-scroll">
              <span className="play-hero-scroll-label">{copy.scroll}</span>
              <DownArrow className="play-hero-scroll-icon" />
            </Link>
          </div>
        </>
      )}
    </section>
  )
}
