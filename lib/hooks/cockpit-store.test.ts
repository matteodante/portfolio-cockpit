import { afterEach, describe, expect, test } from 'bun:test'
import { resetHud, setHud, useHud } from '@/lib/hooks/cockpit-store'

afterEach(() => {
  resetHud()
})

describe('cockpit-store', () => {
  test('skips notifications when values are unchanged', () => {
    resetHud()
    let calls = 0
    const unsub = useHud.subscribe(() => {
      calls += 1
    })
    try {
      setHud({
        speed: 0,
        coords: [0, 0],
        gravity: 0,
        landed: false,
        phase: 'flying',
        vehicle: null,
        shipDistance: 0,
        shipBearing: 0,
        ejected: false,
        hitHull: false,
        canLand: false,
        nearestId: null,
        orbitAngle: 0,
      })
      expect(calls).toBe(0)

      resetHud()
      expect(calls).toBe(0)
    } finally {
      unsub()
    }
  })

  test('preserves coords tuple reference when another field changes', () => {
    setHud({ coords: [12.5, -4.2] })
    const prevCoords = useHud.getState().coords

    let calls = 0
    const unsub = useHud.subscribe(() => {
      calls += 1
    })
    try {
      setHud({ coords: [12.5, -4.2], orbitAngle: 0.5 })
      expect(calls).toBe(1)
      expect(useHud.getState().coords).toBe(prevCoords)
      expect(useHud.getState().orbitAngle).toBe(0.5)
    } finally {
      unsub()
    }
  })

  test('normalizes -0 to +0 to prevent Object.is churn and -0.0 display', () => {
    let calls = 0
    const unsub = useHud.subscribe(() => {
      calls += 1
    })
    try {
      setHud({
        speed: -0,
        coords: [-0, -0],
        gravity: -0,
        shipDistance: -0,
        shipBearing: -0,
        orbitAngle: -0,
      })
      expect(calls).toBe(0)

      setHud({ speed: 3.4, coords: [1, -0], shipBearing: -0 })
      expect(calls).toBe(1)
      const state = useHud.getState()
      expect(Object.is(state.coords[1], 0)).toBe(true)
      expect(Object.is(state.shipBearing, 0)).toBe(true)

      setHud({ speed: -0, coords: [-0, -0] })
      expect(calls).toBe(2)
      expect(Object.is(useHud.getState().speed, 0)).toBe(true)
      expect(Object.is(useHud.getState().coords[0], 0)).toBe(true)
    } finally {
      unsub()
    }
  })

  test('updates all slices and resets cleanly', () => {
    setHud({
      speed: 18.2,
      coords: [42.1, -19.8],
      gravity: 0.45,
      landed: true,
      phase: 'landed',
      vehicle: 'away',
      shipDistance: 27,
      shipBearing: -35,
      ejected: true,
      hitHull: true,
      canLand: true,
      nearestId: 'about',
      orbitAngle: 1.25,
    })

    expect(useHud.getState()).toEqual({
      speed: 18.2,
      coords: [42.1, -19.8],
      gravity: 0.45,
      landed: true,
      phase: 'landed',
      vehicle: 'away',
      shipDistance: 27,
      shipBearing: -35,
      ejected: true,
      hitHull: true,
      canLand: true,
      nearestId: 'about',
      orbitAngle: 1.25,
    })

    resetHud()
    expect(useHud.getState()).toEqual({
      speed: 0,
      coords: [0, 0],
      gravity: 0,
      landed: false,
      phase: 'flying',
      vehicle: null,
      shipDistance: 0,
      shipBearing: 0,
      ejected: false,
      hitHull: false,
      canLand: false,
      nearestId: null,
      orbitAngle: 0,
    })
  })
})
