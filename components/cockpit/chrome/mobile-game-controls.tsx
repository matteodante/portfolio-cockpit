'use client'

import { useEffect, useRef } from 'react'
import {
  type MoveButton,
  setMoveButton,
} from '@/components/cockpit/scene/player/player-events'
import { useHud } from '@/lib/hooks/cockpit-store'
import { useT } from '@/lib/i18n'

const directions = {
  left: ['cockpit.mobile.turnLeft', 180],
  right: ['cockpit.mobile.turnRight', 0],
  back: ['cockpit.controls.reverse', 90],
  forward: ['cockpit.controls.accelerate', -90],
} as const

function FlightButton({ direction }: { direction: MoveButton }) {
  const t = useT()
  const [label, rotation] = directions[direction]
  const pointer = useRef<number | null>(null)
  useEffect(() => () => setMoveButton(direction, false), [direction])
  function release(event: React.PointerEvent<HTMLButtonElement>) {
    if (pointer.current !== event.pointerId) return
    pointer.current = null
    setMoveButton(direction, false)
  }
  return (
    <button
      type="button"
      className="flight-turn"
      data-direction={direction}
      aria-label={t(label)}
      onPointerDown={(event) => {
        if (pointer.current !== null || event.button !== 0) return
        event.preventDefault()
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          return
        }
        pointer.current = event.pointerId
        setMoveButton(direction, true)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          if (!event.repeat) setMoveButton(direction, true)
        }
      }}
      onKeyUp={(event) => {
        if (event.key === 'Enter' || event.key === ' ')
          setMoveButton(direction, false)
      }}
      onBlur={() => setMoveButton(direction, false)}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        aria-hidden="true"
        style={{ transform: `rotate(${rotation}deg)` }}
      >
        <path d="M4 12h16m-7-7 7 7-7 7" />
      </svg>
    </button>
  )
}

export default function MobileGameControls() {
  const phase = useHud((s) => s.phase)
  if (phase === 'dead') return null
  return (
    <div className="flight-turn-controls">
      <FlightButton direction="left" />
      <FlightButton direction="right" />
      <FlightButton direction="back" />
      <FlightButton direction="forward" />
    </div>
  )
}
