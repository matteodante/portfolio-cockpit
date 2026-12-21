'use client'

import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useState,
} from 'react'
import type { Locale } from '@/lib/i18n/config'
import en from '@/lib/i18n/translations/en.json'
import it from '@/lib/i18n/translations/it.json'

export type TranslationKey = keyof typeof en

type Translations = Record<TranslationKey, string>

const messages = {
  en: en satisfies Translations,
  it: it satisfies Translations,
} satisfies Record<Locale, Translations>

interface I18nContextValue {
  locale: Locale
  t: (key: TranslationKey) => string
  unlocked: boolean
  unlock: (code?: string, controller?: AbortController) => Promise<UnlockResult>
}

const I18nContext = createContext<I18nContextValue | null>(null)

export type UnlockResult = 'success' | 'invalid' | 'limited' | 'error'

export function I18nProvider({
  locale,
  children,
}: PropsWithChildren<{ locale: Locale }>) {
  const [overrides, setOverrides] = useState<Partial<Translations> | null>(null)

  // A launch without a code restores an existing HttpOnly session. Passive
  // homepage views never request private translations.
  const unlock = useCallback(
    async (
      code?: string,
      controller = new AbortController()
    ): Promise<UnlockResult> => {
      const { signal } = controller
      const timeout = window.setTimeout(() => controller.abort(), 12_000)
      try {
        if (code) {
          const response = await fetch('/api/unlock', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: code }),
            signal,
          })
          if (response.status === 401) return 'invalid'
          if (response.status === 429) return 'limited'
          if (!response.ok) return 'error'
        }
        const res = await fetch(`/api/translations/${locale}`, {
          cache: 'no-store',
          signal,
        })
        if (!res.ok) return 'error'
        const data = await res.json()
        if (
          signal.aborted ||
          !data ||
          typeof data !== 'object' ||
          Array.isArray(data)
        )
          return 'error'
        setOverrides(data)
        return 'success'
      } catch {
        return 'error'
      } finally {
        window.clearTimeout(timeout)
      }
    },
    [locale]
  )

  const t = (key: TranslationKey) => {
    const override = overrides?.[key]
    if (override !== undefined && override !== '') return override
    const v = messages[locale][key]
    if (process.env.NODE_ENV !== 'production' && v === undefined) {
      console.warn(`[i18n] missing key for locale=${locale}: ${key}`)
    }
    return v ?? key
  }

  return (
    <I18nContext value={{ locale, t, unlocked: overrides !== null, unlock }}>
      {children}
    </I18nContext>
  )
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be inside I18nProvider')
  return ctx
}

export function useT() {
  return useI18n().t
}

export function useUnlock() {
  const { unlocked, unlock } = useI18n()
  return { unlocked, unlock }
}

export type { Locale }
