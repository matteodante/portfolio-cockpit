import { expect, test } from 'bun:test'
import { createCues, WORLDS } from '@/components/cockpit/scene/audio/cues'
import { wellPresence } from '@/components/cockpit/scene/audio/flight-sound'
import type { createSynth } from '@/components/cockpit/scene/audio/synth'
import { WINDSHIELD_TIME } from '@/components/cockpit/scene/player/player-constants'
import { SECTIONS } from '@/lib/data/cockpit-sections'

test('the disk is silent at spawn, swells inward and peaks at capture', () => {
  expect(wellPresence(114)).toBe(0)
  expect(wellPresence(80)).toBe(0)
  expect(wellPresence(60)).toBeLessThan(0.05)
  expect(wellPresence(30)).toBeGreaterThan(wellPresence(60))
  expect(wellPresence(10)).toBeGreaterThan(wellPresence(30))
  expect(wellPresence(5)).toBe(1)
  expect(wellPresence(0)).toBe(1)
})

// Record the score before it reaches browser-only Web Audio nodes.
function capture() {
  const notes: Parameters<ReturnType<typeof createSynth>['play']>[] = []
  const cues = createCues({ play: (...note) => notes.push(note) })
  return { notes, cues }
}

test('every playable planet has its own beacon, surface and alternating steps', () => {
  const { notes, cues } = capture()
  const pitches = new Set<number>()
  for (const { id } of SECTIONS) {
    if (id === 'comm') continue
    const surface = WORLDS[id]
    pitches.add(surface.note)
    cues.landscape(id)
    expect(notes.length).toBeGreaterThan(0)
    notes.length = 0
    cues.foot(surface, -1)
    expect(notes.every((n) => (n[3]?.pan ?? 0) < 0)).toBe(true)
    notes.length = 0
    cues.foot(surface, 1)
    expect(notes.every((n) => (n[3]?.pan ?? 0) > 0)).toBe(true)
    notes.length = 0
  }
  expect(pitches.size).toBe(SECTIONS.length)
})

test('a scrape is quieter than a crash and only ejection scatters glass', () => {
  const { notes, cues } = capture()
  cues.impact('hull', 3)
  const soft = notes[0]![1]
  notes.length = 0
  cues.impact('hull', 24)
  expect(notes[0]![1]).toBeGreaterThan(soft)
  expect(notes.every((n) => !n[3]?.delay)).toBe(true)
  notes.length = 0
  cues.impact('glass', 24)
  const shards = notes.filter((n) => n[3]?.delay)
  expect(shards.length).toBeGreaterThan(1)
  expect(Math.min(...shards.map((n) => n[3]!.delay!))).toBeCloseTo(
    WINDSHIELD_TIME
  )
})

test('panel cues stay audible on the separate output while flight fades', () => {
  const { notes, cues } = capture()
  cues.panel('menu')
  cues.panel('comm')
  cues.panel(null)
  expect(notes.length).toBeGreaterThan(0)
  expect(notes.every((n) => n[3]?.ui && !n[3]?.room)).toBe(true)
})
