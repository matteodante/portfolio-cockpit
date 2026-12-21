'use client'

import { useSyncExternalStore } from 'react'
import { MOBILE_BREAKPOINT } from '@/lib/constants/breakpoints'

export function createMediaQueryStore(query: string) {
  let mql: MediaQueryList | null = null
  const getList = () => {
    if (
      !mql &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function'
    ) {
      mql = window.matchMedia(query)
    }
    return mql
  }
  return {
    subscribe(listener: () => void) {
      const list = getList()
      if (!list) return () => undefined
      list.addEventListener('change', listener)
      return () => list.removeEventListener('change', listener)
    },
    getSnapshot: () => getList()?.matches ?? false,
    getServerSnapshot: () => false,
  }
}

export const mobileQueryStore = createMediaQueryStore(
  `(max-width: ${MOBILE_BREAKPOINT - 1}px), (pointer: coarse)`
)

export function useIsMobile(): boolean {
  return useSyncExternalStore(
    mobileQueryStore.subscribe,
    mobileQueryStore.getSnapshot,
    mobileQueryStore.getServerSnapshot
  )
}
