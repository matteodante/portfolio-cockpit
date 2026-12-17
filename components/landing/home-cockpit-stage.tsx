'use client'

import '@/components/cockpit/cockpit.css'
import { useLayoutEffect } from 'react'
import CockpitApp, {
  type CockpitEmbeddedProps,
} from '@/components/cockpit/cockpit-app'
import type { Locale } from '@/lib/i18n/config'

type Props = {
  locale: Locale
  embedded: CockpitEmbeddedProps
  onMounted: () => void
}

export default function HomeCockpitStage({
  locale,
  embedded,
  onMounted,
}: Props) {
  useLayoutEffect(() => {
    onMounted()
  }, [onMounted])

  return <CockpitApp locale={locale} embedded={embedded} />
}
