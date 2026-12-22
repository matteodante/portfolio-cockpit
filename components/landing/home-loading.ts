import { create } from 'zustand'

type HomeLoading = {
  /** 0–1, how much of the project flight is ready to draw. */
  flight: number
  /** The flight is ready, or this visit does not use it. */
  flightDone: boolean
  /** The hero's live astronaut is on screen, or its poster stays. */
  heroDone: boolean
  /** The visitor chose to enter without 3D. */
  skipped: boolean
  /** The curtain is gone. It never returns on client-side navigation. */
  finished: boolean
}

/** What the opening screen waits for before the page can scroll. */
export const useHomeLoading = create<HomeLoading>(() => ({
  flight: 0,
  flightDone: false,
  heroDone: false,
  skipped: false,
  finished: false,
}))
