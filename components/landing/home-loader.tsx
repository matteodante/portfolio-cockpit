'use client'

import { useEffect, useState } from 'react'
import { useHomeLoading } from '@/components/landing/home-loading'
import '@/components/landing/home-loader.css'

const LEAVE_MS = 900
const OFFER_SKIP_MS = 5000
const GIVE_UP_MS = 45_000

type HomeLoaderProps = {
  word: string
  label: string
  skip: string
}

const skipFlight = () => useHomeLoading.setState({ skipped: true })

/**
 * The first visit downloads the 3D models here, so the page never scrolls
 * through empty scenes. Without scripts or motion this screen is not shown.
 */
export default function HomeLoader({ word, label, skip }: HomeLoaderProps) {
  const { flight, flightDone, heroDone, skipped, finished } = useHomeLoading()
  const [canSkip, setCanSkip] = useState(false)
  const done = skipped || (flightDone && heroDone)
  const progress = done ? 1 : flight * 0.85 + (heroDone ? 0.1 : 0)
  const percent = Math.round(progress * 100)

  useEffect(() => {
    if (finished || done) return
    const offer = window.setTimeout(() => setCanSkip(true), OFFER_SKIP_MS)
    const giveUp = window.setTimeout(skipFlight, GIVE_UP_MS)
    return () => {
      window.clearTimeout(offer)
      window.clearTimeout(giveUp)
    }
  }, [finished, done])

  useEffect(() => {
    if (!done || finished) return
    const timer = window.setTimeout(
      () => useHomeLoading.setState({ finished: true }),
      LEAVE_MS
    )
    return () => window.clearTimeout(timer)
  }, [done, finished])

  // The page behind the curtain is not reachable by keyboard either.
  useEffect(() => {
    if (
      finished ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    const covered = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.landing, .home-assistant, .analytics-controls'
      )
    )
    for (const element of covered) element.inert = true
    return () => {
      for (const element of covered) element.inert = false
    }
  }, [finished])

  if (finished) return null
  return (
    <div className="home-loader" data-leaving={done ? '' : undefined}>
      <div
        className="home-loader-gauge"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span className="home-loader-word" aria-hidden="true">
          {word}
          <span
            className="home-loader-fill"
            style={{ clipPath: `inset(-10% ${100 - percent}% -10% 0)` }}
          >
            {word}
          </span>
        </span>
        <span className="home-loader-label" aria-hidden="true">
          <span>{label}</span>
          <span>{percent}%</span>
        </span>
      </div>
      {canSkip && !done && (
        <button type="button" className="home-loader-skip" onClick={skipFlight}>
          {skip}
        </button>
      )}
    </div>
  )
}
