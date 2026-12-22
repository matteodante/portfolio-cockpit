'use client'

import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Link from 'next/link'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { observeBrandsWall } from '@/components/landing/brands-motion'
import { observeContactFilm } from '@/components/landing/contact-film-motion'
import {
  canFly,
  createProjectFlight,
} from '@/components/landing/flight/project-flight'
import { useHomeLoading } from '@/components/landing/home-loading'

type LandingMotionProps = {
  children: ReactNode
  className: string
  sections: readonly { id: string; label: string }[]
  labels: {
    navigation: string
    section: string
    pause: string
    resume: string
  }
}

const clamp = (value: number) => Math.max(0, Math.min(1, value))

function makeStars() {
  let seed = 1729
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  return Array.from({ length: 700 }, () => ({
    x: random(),
    y: random(),
    radius: 0.3 + random() * 0.8,
    opacity: 0.12 + random() * 0.4,
  }))
}

export default function LandingMotion({
  children,
  className,
  sections,
  labels,
}: LandingMotionProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const configureRef = useRef<(() => void) | null>(null)
  const pausedRef = useRef(false)
  const [paused, setPaused] = useState(false)
  const [eligible, setEligible] = useState(false)
  const [current, setCurrent] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuId = useId()

  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!(root && canvas)) return
    gsap.registerPlugin(ScrollTrigger)

    const drawing = canvas.getContext('2d')
    const starTile = document.createElement('canvas')
    const starTileCtx = starTile.getContext('2d')
    const stars = makeStars()
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stops = sections.flatMap(({ id }, index) => {
      const element = root.querySelector<HTMLElement>(`#${id}`)
      return element ? [{ element, index, top: 0 }] : []
    })
    let context: gsap.Context | undefined
    let triggers: ScrollTrigger[] = []
    let width = window.innerWidth
    let height = window.innerHeight
    let scrollEnd = 1
    let active = 0
    let cinema = false
    let refreshTimer = 0
    let mounted = true
    let grounded = !canFly()
    let lastScrolled: boolean | undefined
    let lastStarOffset = Number.NaN

    const paintStarTile = (dpr: number) => {
      starTile.width = canvas.width
      starTile.height = canvas.height
      if (!starTileCtx) return
      starTileCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
      starTileCtx.clearRect(0, 0, width, height)
      starTileCtx.fillStyle = '#f2ede3'
      for (const star of stars) {
        const x = star.x * width
        const y = star.y * height
        starTileCtx.globalAlpha = star.opacity
        starTileCtx.beginPath()
        starTileCtx.arc(x, y, star.radius, 0, Math.PI * 2)
        starTileCtx.fill()
        if (y < star.radius) {
          starTileCtx.beginPath()
          starTileCtx.arc(x, y + height, star.radius, 0, Math.PI * 2)
          starTileCtx.fill()
        } else if (y > height - star.radius) {
          starTileCtx.beginPath()
          starTileCtx.arc(x, y - height, star.radius, 0, Math.PI * 2)
          starTileCtx.fill()
        }
      }
      starTileCtx.globalAlpha = 1
    }

    const measure = () => {
      width = window.innerWidth
      height = window.innerHeight
      for (const stop of stops) {
        stop.top = stop.element.getBoundingClientRect().top + window.scrollY
      }
      scrollEnd = Math.max(1, document.documentElement.scrollHeight - height)
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const nextWidth = Math.round(width * dpr)
      const nextHeight = Math.round(height * dpr)
      if (
        canvas.width !== nextWidth ||
        canvas.height !== nextHeight ||
        starTile.width !== nextWidth ||
        starTile.height !== nextHeight
      ) {
        canvas.width = nextWidth
        canvas.height = nextHeight
        drawing?.setTransform(dpr, 0, 0, dpr, 0, 0)
        paintStarTile(dpr)
        lastStarOffset = Number.NaN
      }
    }
    const updateChrome = () => {
      if (document.hidden) return
      const scroll = window.scrollY
      let next = 0
      for (const stop of stops) {
        if (scroll + Math.max(100, height * 0.32) >= stop.top) next = stop.index
      }
      if (next !== active) {
        active = next
        setCurrent(next)
      }
      const scrolled = scroll > 80
      if (scrolled !== lastScrolled) {
        lastScrolled = scrolled
        root.toggleAttribute('data-scrolled', scrolled)
      }
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleY(${clamp(scroll / scrollEnd)})`
      }
      if (!drawing || height <= 0) return
      const travel = cinema ? scroll * 0.025 : 0
      const offset = ((travel % height) + height) % height
      if (offset === lastStarOffset) return
      lastStarOffset = offset
      drawing.clearRect(0, 0, width, height)
      if (offset === 0) {
        drawing.drawImage(starTile, 0, 0, width, height)
      } else {
        drawing.drawImage(starTile, 0, -offset, width, height)
        drawing.drawImage(starTile, 0, height - offset, width, height)
      }
    }
    const sync = () => {
      ScrollTrigger.update()
      for (const trigger of triggers) trigger.getTween()?.progress(1)
      updateChrome()
    }
    const onLayout = () => {
      window.clearTimeout(refreshTimer)
      refreshTimer = window.setTimeout(() => {
        if (document.hidden) return
        ScrollTrigger.refresh()
        sync()
      }, 80)
    }
    const configure = () => {
      measure()
      const scroll = window.scrollY
      let anchor = 0
      for (let i = 1; i < stops.length; i++) {
        if ((stops[i]?.top ?? 0) <= scroll) anchor = i
      }
      const start = stops[anchor]?.top ?? 0
      const end = stops[anchor + 1]?.top ?? scrollEnd + height
      const fraction = clamp((scroll - start) / Math.max(1, end - start))
      const previousMode = cinema
      context?.revert()
      triggers = []
      cinema = !(reducedMotion.matches || pausedRef.current)
      setEligible(!reducedMotion.matches)
      if (cinema) root.setAttribute('data-cinema', 'true')
      else root.removeAttribute('data-cinema')
      root.toggleAttribute('data-flight', cinema && !grounded)
      if (!cinema || grounded)
        useHomeLoading.setState({
          flightDone: true,
          heroDone: true,
          finished: true,
        })
      measure()
      // Only mode changes reposition the page, never mobile address-bar resizes.
      if (cinema !== previousMode && scroll > 0) {
        const newStart = stops[anchor]?.top ?? 0
        const newEnd = stops[anchor + 1]?.top ?? scrollEnd + height
        window.scrollTo({
          top: newStart + fraction * (newEnd - newStart),
          behavior: 'instant',
        })
      }
      context = gsap.context(() => {
        triggers.push(
          ScrollTrigger.create({
            start: 0,
            end: 'max',
            onUpdate: updateChrome,
            onRefresh: () => {
              measure()
              updateChrome()
            },
          })
        )
        if (!cinema) return
        for (const element of root.querySelectorAll<HTMLElement>(
          '[data-cinema-scene], [data-parallax]'
        )) {
          const scene = element.hasAttribute('data-cinema-scene')
          const property = scene ? '--scene-progress' : '--parallax-progress'
          const timeline = gsap
            .timeline({
              scrollTrigger: {
                trigger: element,
                start: scene ? 'top top' : 'top bottom',
                end: 'bottom top',
                scrub: 0.3,
                invalidateOnRefresh: true,
              },
            })
            .fromTo(
              element,
              { [property]: 0 },
              {
                [property]: scene ? 0.25 : 1,
                duration: 1,
                ease: 'none',
              }
            )
          if (timeline.scrollTrigger) triggers.push(timeline.scrollTrigger)
        }
        const brands = root.querySelector<HTMLElement>('.brands-scene')
        const stopWall = brands ? observeBrandsWall(brands) : undefined
        // Without the 3D flight the same content is a list with its covers.
        const land = grounded
          ? undefined
          : createProjectFlight(
              root,
              (loaded) =>
                useHomeLoading.setState({
                  flight: loaded,
                  flightDone: loaded === 1,
                }),
              () => {
                grounded = true
                configure()
              }
            )
        const contact = root.querySelector<HTMLElement>('[data-contact-film]')
        const stopContact =
          grounded && contact ? observeContactFilm(contact) : undefined
        return () => {
          stopWall?.()
          land?.()
          stopContact?.()
        }
      }, root)
      sync()
      if (document.hidden) {
        for (const trigger of triggers) trigger.disable(false)
      }
    }
    const onVisibility = () => {
      if (document.hidden) {
        window.clearTimeout(refreshTimer)
        for (const trigger of triggers) trigger.disable(false)
      } else {
        for (const trigger of triggers) trigger.enable(false, false)
        onLayout()
      }
    }

    configure()
    configureRef.current = configure
    // Entering without 3D is the same choice as reducing motion in the menu.
    const stopLoading = useHomeLoading.subscribe((now, before) => {
      if (!now.skipped || before.skipped) return
      pausedRef.current = true
      setPaused(true)
      configure()
    })
    root.setAttribute('data-interactive', 'true')
    let observedSize = ''
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const size = `${entry.contentRect.width}:${entry.contentRect.height}`
      if (size === observedSize) return
      observedSize = size
      onLayout()
    })
    observer.observe(root.querySelector('main') ?? root)
    void document.fonts.ready.then(() => {
      if (mounted) onLayout()
    })
    root.addEventListener('load', onLayout, true)
    window.addEventListener('resize', onLayout)
    window.addEventListener('hashchange', sync)
    reducedMotion.addEventListener('change', configure)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      mounted = false
      stopLoading()
      window.clearTimeout(refreshTimer)
      observer.disconnect()
      context?.revert()
      root.removeEventListener('load', onLayout, true)
      window.removeEventListener('resize', onLayout)
      window.removeEventListener('hashchange', sync)
      reducedMotion.removeEventListener('change', configure)
      document.removeEventListener('visibilitychange', onVisibility)
      configureRef.current = null
      root.removeAttribute('data-interactive')
      root.removeAttribute('data-cinema')
      root.removeAttribute('data-flight')
      root.removeAttribute('data-scrolled')
    }
  }, [sections])

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !navRef.current?.contains(event.target)
      ) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  return (
    <div
      ref={rootRef}
      className={`landing ${className}`}
      data-section={sections[current]?.id}
    >
      <canvas
        ref={canvasRef}
        className="landing-stars"
        aria-hidden="true"
        tabIndex={-1}
      />
      {children}
      <nav
        ref={navRef}
        className="landing-section-nav"
        aria-label={labels.navigation}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setMenuOpen(false)
        }}
      >
        <button
          ref={triggerRef}
          className="landing-section-trigger"
          type="button"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="sr-only">{labels.section}</span>
          <span>{sections[current]?.label}</span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <path d="m3 7.5 3-3 3 3" stroke="currentColor" strokeWidth="1" />
          </svg>
        </button>
        <ol id={menuId} className="landing-section-menu" hidden={!menuOpen}>
          {sections.map((section, index) => (
            <li key={section.id}>
              <Link
                href={`#${section.id}`}
                aria-current={current === index ? 'location' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {section.label}
              </Link>
            </li>
          ))}
          {eligible && (
            <li>
              <button
                className="landing-motion-toggle"
                type="button"
                onClick={() => {
                  const next = !pausedRef.current
                  pausedRef.current = next
                  setPaused(next)
                  configureRef.current?.()
                }}
              >
                {paused ? labels.resume : labels.pause}
              </button>
            </li>
          )}
        </ol>
      </nav>
      <div className="landing-progress" aria-hidden="true">
        <span ref={progressRef} />
      </div>
    </div>
  )
}
