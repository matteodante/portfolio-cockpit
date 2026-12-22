'use client'

import Image from 'next/image'
import Link from 'next/link'
import {
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { FlightLoadStage } from '@/components/cockpit/scene/build-world'
import {
  downloadModel,
  resetDownloads,
} from '@/components/cockpit/scene/player/model-download'
import { canFly } from '@/components/landing/flight/project-flight'
import { useHomeLoading } from '@/components/landing/home-loading'
import { cvPdfPath } from '@/lib/constants/site'
import { type UnlockResult, useT, useUnlock } from '@/lib/i18n'
import type { Locale } from '@/lib/i18n/config'

type CockpitComponent =
  typeof import('@/components/cockpit/cockpit-app').default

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

function DownArrow() {
  return (
    <svg
      width="16"
      height="22"
      viewBox="0 0 16 22"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 2v17m-5-5 5 5 5-5"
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
  const t = useT()
  const { unlocked, unlock } = useUnlock()
  const playRef = useRef<HTMLButtonElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const verificationRef = useRef<AbortController | null>(null)
  const [verification, setVerification] = useState<
    UnlockResult | 'pending' | null
  >(null)
  const checking = verification === 'pending'
  const error = checking || verification === 'success' ? null : verification
  const playingRef = useRef(false)
  const sessionChecked = useRef(false)
  const inViewRef = useRef(true)
  const motionPausedRef = useRef(false)
  const [mountScene, setMountScene] = useState(false)
  const [CockpitApp, setCockpitApp] = useState<CockpitComponent | null>(null)
  const [loadStage, setLoadStage] = useState<FlightLoadStage | 'loading'>(
    'loading'
  )
  const [flightReady, setFlightReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [inView, setInView] = useState(true)
  const [motionPaused, setMotionPaused] = useState(false)
  const [sceneReady, setSceneReady] = useState(false)
  const [sceneUnavailable, setSceneUnavailable] = useState(false)

  const cancelRef = useRef<HTMLButtonElement>(null)

  const cancelVerification = useCallback(() => {
    if (!verificationRef.current) return
    verificationRef.current.abort()
    verificationRef.current = null
    setVerification(null)
  }, [])

  // Fetch in parallel with the Three.js chunk. The project flight shares these bytes.
  const mountPilot = useCallback(() => {
    void downloadModel('astronaut')
    setMountScene(true)
  }, [])

  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        const visible = entry.isIntersecting && entry.intersectionRatio >= 0.01
        inViewRef.current = visible
        setInView(visible)
        if (!visible) cancelVerification()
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
      verificationRef.current?.abort()
      verificationRef.current = null
      io.disconnect()
      mo?.disconnect()
    }
  }, [cancelVerification])

  // The opening screen also waits for the live astronaut, when it is in view.
  useEffect(() => {
    if (useHomeLoading.getState().finished) return
    if (
      window.location.hash ||
      window.scrollY >= 48 ||
      !canFly() ||
      !isAutoMountAllowed(false)
    ) {
      useHomeLoading.setState({ heroDone: true })
      return
    }
    mountPilot()
  }, [mountPilot])

  useEffect(() => {
    if (sceneReady || sceneUnavailable)
      useHomeLoading.setState({ heroDone: true })
  }, [sceneReady, sceneUnavailable])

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
      mountPilot()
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
  }, [mountPilot, mountScene, sceneUnavailable])

  const handleExit = useCallback(() => {
    playingRef.current = false
    setPlaying(false)
    setFlightReady(false)
    requestAnimationFrame(() => {
      playRef.current?.focus({ preventScroll: true })
    })
  }, [])

  useEffect(() => {
    if (!checking && (!playing || flightReady)) return
    if (playing) cancelRef.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return
      if (checking) cancelVerification()
      else handleExit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [checking, playing, flightReady, cancelVerification, handleExit])

  const handlePlayWarm = useCallback(() => {
    if (mountScene || sceneUnavailable) return
    if (!isAutoMountAllowed(motionPausedRef.current)) return
    mountPilot()
  }, [mountPilot, mountScene, sceneUnavailable])

  const handlePlayPointerEnter = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'touch') return
      handlePlayWarm()
    },
    [handlePlayWarm]
  )

  async function handlePlay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (verificationRef.current) {
      cancelVerification()
      return
    }
    const code = codeRef.current?.value
    if (!unlocked && code) {
      const request = new AbortController()
      verificationRef.current = request
      setVerification('pending')
      const result = await unlock(code, request)
      if (verificationRef.current !== request) return
      verificationRef.current = null
      setVerification(result)
      if (result !== 'success') {
        codeRef.current?.select()
        return
      }
    } else if (!(unlocked || sessionChecked.current)) {
      sessionChecked.current = true
      void unlock()
    }
    mountPilot()
    void downloadModel('ship')
    setLoadStage('loading')
    setSceneUnavailable(false)
    playingRef.current = true
    setPlaying(true)
  }

  const handleReady = useCallback((flight: boolean) => {
    setSceneReady(true)
    if (flight && playingRef.current) setFlightReady(true)
  }, [])

  const handleUnavailable = useCallback(() => {
    resetDownloads()
    const wasPlaying = playingRef.current
    playingRef.current = false
    setMountScene(false)
    setSceneReady(false)
    setFlightReady(false)
    setSceneUnavailable(true)
    setPlaying(false)
    if (wasPlaying) {
      requestAnimationFrame(() => {
        playRef.current?.focus({ preventScroll: true })
      })
    }
  }, [])

  // Keep failed or stale chunk requests local to the optional 3D scene.
  useEffect(() => {
    if (!mountScene || CockpitApp) return
    let active = true
    void import('@/components/cockpit/cockpit-app').then(
      (module) => {
        if (active) setCockpitApp(() => module.default)
      },
      () => {
        if (active) handleUnavailable()
      }
    )
    return () => {
      active = false
    }
  }, [mountScene, CockpitApp, handleUnavailable])

  useEffect(() => {
    if (!playing || flightReady) return
    const timeout = window.setTimeout(handleUnavailable, 45000)
    return () => window.clearTimeout(timeout)
  }, [playing, flightReady, handleUnavailable])

  const showLiveScene = sceneReady && !sceneUnavailable
  const playLabel = sceneUnavailable ? t('home.playHero.retry') : copy.cta
  const lead = (() => {
    if (checking) return t('home.playHero.checking')
    if (error) return t(`cockpit.intro.unlock.${error}`)
    if (sceneUnavailable) return t('cockpit.flight.unavailable')
    if (unlocked) return t('cockpit.intro.unlock.success')
    return copy.lead
  })()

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
          {CockpitApp && (
            <CockpitApp
              locale={locale}
              playing={playing}
              flightReady={flightReady}
              inView={inView}
              motionPaused={motionPaused}
              onExit={handleExit}
              onLoading={setLoadStage}
              onReady={handleReady}
              onUnavailable={handleUnavailable}
            />
          )}
          {playing && !flightReady && (
            <div className="play-hero-booting" data-viewport-lock>
              <div role="status" className="play-loading">
                <span className="play-loading-orbit" aria-hidden="true" />
                {t(`home.playHero.${loadStage}`)}
              </div>
              <button
                type="button"
                ref={cancelRef}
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
              <p className="play-hero-lead" id="play-lead" role="status">
                {lead}
              </p>
              <form
                className="play-hero-actions"
                onSubmit={handlePlay}
                aria-busy={checking}
                autoComplete="off"
              >
                <button
                  ref={playRef}
                  type="submit"
                  className="play-hero-cta"
                  onPointerEnter={handlePlayPointerEnter}
                  onFocus={handlePlayWarm}
                >
                  {!checking && <PlayIcon />}
                  <span>
                    {checking ? t('home.playHero.cancel') : playLabel}
                  </span>
                </button>
                {!unlocked && (
                  <label className="play-code">
                    <svg
                      width="16"
                      height="18"
                      viewBox="0 0 16 18"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      aria-hidden="true"
                    >
                      <rect x="2" y="7" width="12" height="10" rx="2" />
                      <path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M8 10.5v3" />
                    </svg>
                    <input
                      ref={codeRef}
                      type="password"
                      maxLength={256}
                      autoComplete="off"
                      enterKeyHint="go"
                      placeholder={t('cockpit.intro.unlock.placeholder')}
                      aria-label={t('cockpit.intro.unlock.label')}
                      aria-describedby="play-lead"
                      aria-invalid={Boolean(error)}
                      readOnly={checking}
                      onChange={() => setVerification(null)}
                    />
                  </label>
                )}
              </form>
              {sceneUnavailable && (
                <Link
                  className="play-download"
                  prefetch={false}
                  href={cvPdfPath(locale, unlocked) as `/${string}`}
                  download
                >
                  {t('cockpit.mobile.downloadCv')}
                </Link>
              )}
              <noscript>
                <Link
                  className="play-hero-cta"
                  href={cvPdfPath(locale, false) as `/${string}`}
                  download
                >
                  {t('cockpit.mobile.downloadCv')}
                </Link>
              </noscript>
            </div>
            <Link
              href="#intro"
              className="play-hero-scroll"
              aria-label={copy.scroll}
            >
              <span className="play-hero-scroll-label">{copy.scroll}</span>
              <DownArrow />
            </Link>
          </div>
        </>
      )}
    </section>
  )
}
