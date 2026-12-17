'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import {
  type AstronautInstance,
  buildWorld,
  type PlanetsInstance,
  type ThrustersInstance,
} from '@/components/cockpit/scene/build-world'
import type {
  CockpitSectionId,
  PlanetSection,
} from '@/lib/data/cockpit-sections'

type Props = {
  initialSections: readonly PlanetSection[]
  sectionLabels: Record<CockpitSectionId, string>
  started: boolean
  suspended: boolean
  onNearChange: (section: PlanetSection | null) => void
  onDockRequest: (section: PlanetSection) => void
  onUnavailable: () => void
  onReady?: () => void
}

export function CockpitScene({
  initialSections,
  sectionLabels,
  started,
  suspended,
  onNearChange,
  onDockRequest,
  onUnavailable,
  onReady,
}: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null)

  const astronautRef = useRef<AstronautInstance | null>(null)
  const thrustersRef = useRef<ThrustersInstance | null>(null)
  const planetsRef = useRef<PlanetsInstance | null>(null)
  const lockedRef = useRef<PlanetSection | null>(null)
  const wakeRef = useRef<(() => void) | null>(null)

  const handlersRef = useRef({
    onNearChange,
    onDockRequest,
    onUnavailable,
    ...(onReady ? { onReady } : {}),
  })

  const startedRef = useRef(started)

  const suspendedRef = useRef(suspended)

  useLayoutEffect(() => {
    handlersRef.current = {
      onNearChange,
      onDockRequest,
      onUnavailable,
      ...(onReady ? { onReady } : {}),
    }
    const startedChanged = startedRef.current !== started
    const resumed = suspendedRef.current && !suspended
    startedRef.current = started
    suspendedRef.current = suspended
    if (resumed || startedChanged) wakeRef.current?.()
  }, [onNearChange, onDockRequest, onUnavailable, onReady, started, suspended])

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
      suspendedRef,
      handlersRef,
      refs: {
        astronaut: astronautRef,
        thrusters: thrustersRef,
        planets: planetsRef,
        locked: lockedRef,
        wake: wakeRef,
      },
    })
  }, [])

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
    />
  )
}
