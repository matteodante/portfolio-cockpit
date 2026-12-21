'use client'

import { useEffect, useRef, useState } from 'react'
import type { SoundPanel } from '@/components/cockpit/scene/audio/cues'
import {
  createFlightSound,
  type FlightSound,
} from '@/components/cockpit/scene/audio/flight-sound'

// Keep the preference of anyone who muted the previous soundtrack.
const STORAGE_KEY = 'cockpit:music-muted'

// A browser can refuse playback or revoke the audio device. Flight stays usable.
const ignoreAudioError = () => undefined

export function useCockpitAudio(active: boolean, panel: SoundPanel) {
  const sound = useRef<FlightSound | null>(null)
  const context = useRef<AudioContext | null>(null)
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (!active || muted || !window.AudioContext) return
    let ctx: AudioContext
    try {
      ctx = new AudioContext()
      context.current = ctx
      sound.current = createFlightSound(ctx)
    } catch {
      void context.current?.close().catch(ignoreAudioError)
      context.current = null
      return
    }
    return () => {
      sound.current?.silence()
      sound.current = null
      context.current = null
      // Let the gain ramp finish before releasing the device.
      window.setTimeout(() => void ctx.close().catch(ignoreAudioError), 45)
    }
  }, [active, muted])

  useEffect(() => {
    const ctx = context.current
    if (!active || muted || !ctx) return
    let paused = false
    const suspend = () => {
      if (ctx.state !== 'closed') void ctx.suspend().catch(ignoreAudioError)
    }
    const resume = () => {
      if (
        !(document.hidden || paused) &&
        ctx.state !== 'running' &&
        ctx.state !== 'closed'
      )
        void ctx.resume().catch(ignoreAudioError)
    }
    const visibility = () => (document.hidden ? suspend() : resume())
    visibility()
    sound.current?.setPanel(panel)
    // Let the interface cue ring out, then sleep along with the scene.
    const timer = panel
      ? window.setTimeout(() => {
          paused = true
          suspend()
        }, 420)
      : undefined
    document.addEventListener('visibilitychange', visibility)
    // Some mobile browsers require another gesture after a lazy mount.
    window.addEventListener('pointerdown', resume, { passive: true })
    window.addEventListener('pointerup', resume, { passive: true })
    window.addEventListener('keydown', resume, { passive: true })
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pointerdown', resume)
      window.removeEventListener('pointerup', resume)
      window.removeEventListener('keydown', resume)
    }
  }, [active, muted, panel])

  function toggle() {
    setMuted(!muted)
    try {
      localStorage.setItem(STORAGE_KEY, muted ? '0' : '1')
    } catch {
      // Storage may be disabled. The in-memory switch still works.
    }
  }

  return { muted, toggle, sound }
}
