'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import {
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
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

type ConnectionLike = {
  saveData?: boolean
}

function isAutoMountAllowed(motionPaused: boolean): boolean {
  if (motionPaused) return false
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false
  }
  const connection = (navigator as Navigator & { connection?: ConnectionLike })
    .connection
  if (connection?.saveData) return false
  return true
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
  const inViewRef = useRef(true)
  const motionPausedRef = useRef(false)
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
    const el = sectionRef.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        inViewRef.current = entry.isIntersecting
        setInView(entry.isIntersecting)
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
        const paused = interactive && !cinema
        motionPausedRef.current = paused
        setMotionPaused(paused)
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

  useEffect(() => {
    if (mountScene || sceneUnavailable) return
    let cancelled = false
    let idleId: number | null = null
    let timerId: number | null = null
    let loadHandler: (() => void) | null = null

    const clearPending = () => {
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId)
        idleId = null
      }
      if (timerId !== null) {
        window.clearTimeout(timerId)
        timerId = null
      }
      if (loadHandler) {
        window.removeEventListener('load', loadHandler)
        loadHandler = null
      }
    }

    const triggerMount = () => {
      idleId = null
      timerId = null
      if (
        cancelled ||
        document.hidden ||
        !inViewRef.current ||
        window.scrollY >= 48 ||
        !isAutoMountAllowed(motionPausedRef.current)
      ) {
        return
      }
      setMountScene(true)
    }

    const scheduleMount = (delayMs: number) => {
      if (cancelled || idleId !== null || timerId !== null || loadHandler) {
        return
      }
      const enqueue = () => {
        if (cancelled) return
        if (delayMs > 0) {
          timerId = window.setTimeout(triggerMount, delayMs)
          return
        }
        if (typeof window.requestIdleCallback === 'function') {
          idleId = window.requestIdleCallback(triggerMount, { timeout: 800 })
        } else {
          timerId = window.setTimeout(triggerMount, 150)
        }
      }
      if (document.readyState === 'complete') {
        enqueue()
      } else {
        loadHandler = () => {
          loadHandler = null
          enqueue()
        }
        window.addEventListener('load', loadHandler, { once: true })
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      scheduleMount(0)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest('.landing-motion-toggle')
      ) {
        return
      }
      scheduleMount(event.pointerType === 'touch' ? 300 : 0)
    }
    const onKeyDown = () => {
      scheduleMount(0)
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('keydown', onKeyDown, { passive: true })

    return () => {
      cancelled = true
      clearPending()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mountScene, sceneUnavailable])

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

  const handlePlayWarm = useCallback(() => {
    if (mountScene || sceneUnavailable) return
    if (!isAutoMountAllowed(motionPausedRef.current)) return
    setMountScene(true)
  }, [mountScene, sceneUnavailable])

  const handlePlayPointerEnter = useCallback(
    (event: ReactPointerEvent<HTMLAnchorElement>) => {
      if (event.pointerType === 'touch') return
      handlePlayWarm()
    },
    [handlePlayWarm]
  )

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
      <picture className="play-hero-poster">
        <source
          media="(aspect-ratio < 13/25), (aspect-ratio < 3/5) and (height >= 740px)"
          srcSet="/landing-v2/play/aurora-phone.webp"
        />
        <source
          media="(aspect-ratio < 9/10) and (height < 740px)"
          srcSet="/landing-v2/play/aurora-compact.webp"
        />
        <source
          media="(aspect-ratio < 9/10)"
          srcSet="/landing-v2/play/aurora-portrait.webp"
        />
        <source
          media="(height < 540px)"
          srcSet="/landing-v2/play/aurora-landscape.webp"
        />
        <source
          media="(aspect-ratio < 13/10)"
          srcSet="/landing-v2/play/aurora-tablet.webp"
        />
        <source
          media="(aspect-ratio >= 2/1)"
          srcSet="/landing-v2/play/aurora-cinema.webp"
        />
        <Image
          src="/landing-v2/play/aurora-wide.webp"
          alt=""
          width={1910}
          height={1040}
          unoptimized
          loading="eager"
          fetchPriority="high"
          className="play-hero-poster-image"
        />
      </picture>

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
                  onPointerEnter={handlePlayPointerEnter}
                  onFocus={handlePlayWarm}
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
