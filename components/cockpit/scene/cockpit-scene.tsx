'use client'

import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react'
import type { FlightSound } from '@/components/cockpit/scene/audio/flight-sound'
import {
  type AstronautInstance,
  buildWorld,
  type FlightLoadStage,
  type PlanetsInstance,
  type ThrustersInstance,
} from '@/components/cockpit/scene/build-world'
import { COCKPIT_EVENT_VEHICLE } from '@/components/cockpit/scene/player/player-events'
import type {
  CockpitSectionId,
  PlanetSection,
} from '@/lib/data/cockpit-sections'
import { useT } from '@/lib/i18n'

type Props = {
  sound: RefObject<FlightSound | null>
  initialSections: readonly PlanetSection[]
  sectionLabels: Record<CockpitSectionId, string>
  started: boolean
  suspended: boolean
  onNearChange: (section: PlanetSection | null) => void
  onDockRequest: (section: PlanetSection) => void
  onUnavailable: () => void
  onLoading: (stage: FlightLoadStage) => void
  onReady: (flight: boolean) => void
}

export function CockpitScene({
  sound,
  initialSections,
  sectionLabels,
  started,
  suspended,
  onNearChange,
  onDockRequest,
  onUnavailable,
  onLoading,
  onReady,
}: Props) {
  const t = useT()
  const mountRef = useRef<HTMLDivElement | null>(null)
  const boardingRef = useRef<HTMLButtonElement | null>(null)

  const astronautRef = useRef<AstronautInstance | null>(null)
  const thrustersRef = useRef<ThrustersInstance | null>(null)
  const planetsRef = useRef<PlanetsInstance | null>(null)
  const lockedRef = useRef<PlanetSection | null>(null)
  const wakeRef = useRef<(() => void) | null>(null)

  const handlersRef = useRef({
    onNearChange,
    onDockRequest,
    onUnavailable,
    onLoading,
    onReady,
  })

  const startedRef = useRef(started)
  const startedEpochRef = useRef(0)

  const suspendedRef = useRef(suspended)

  useLayoutEffect(() => {
    handlersRef.current = {
      onNearChange,
      onDockRequest,
      onUnavailable,
      onLoading,
      onReady,
    }
    const startedChanged = startedRef.current !== started
    const resumed = suspendedRef.current && !suspended
    startedRef.current = started
    if (startedChanged) startedEpochRef.current += 1
    suspendedRef.current = suspended
    if (resumed || startedChanged) wakeRef.current?.()
  }, [
    onNearChange,
    onDockRequest,
    onUnavailable,
    onLoading,
    onReady,
    started,
    suspended,
  ])

  const mountLabelsRef = useRef(sectionLabels)
  const initialSectionsRef = useRef(initialSections)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    return buildWorld({
      mount,
      sections: initialSectionsRef.current,
      labelsRef: mountLabelsRef,
      startedRef,
      startedEpochRef,
      suspendedRef,
      handlersRef,
      refs: {
        sound,
        boarding: boardingRef,
        astronaut: astronautRef,
        thrusters: thrustersRef,
        planets: planetsRef,
        locked: lockedRef,
        wake: wakeRef,
      },
    })
  }, [sound])

  useEffect(() => {
    mountLabelsRef.current = sectionLabels
    planetsRef.current?.updateLabels(sectionLabels)
  }, [sectionLabels])

  return (
    <div
      ref={mountRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        pointerEvents: started ? 'auto' : 'none',
        touchAction: started ? 'none' : 'pan-y',
      }}
    >
      {started && !suspended && (
        <button
          ref={boardingRef}
          type="button"
          className="ship-board-tip"
          aria-label={t('cockpit.flight.board')}
          aria-keyshortcuts="Q"
          hidden
          onClick={() => window.dispatchEvent(new Event(COCKPIT_EVENT_VEHICLE))}
        >
          <span>
            <kbd className="flight-keyboard-only">Q</kbd>
            {t('cockpit.flight.board')}
          </span>
        </button>
      )}
    </div>
  )
}
