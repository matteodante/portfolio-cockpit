'use client'

import { type FormEvent, useId, useState } from 'react'
import { COCKPIT_ACCENT } from '@/lib/constants/theme'
import { useT, useUnlock } from '@/lib/i18n'

type UnlockState = 'idle' | 'submitting' | 'success' | 'invalid' | 'error'

export default function CvAccess() {
  const t = useT()
  const { unlocked, applyUnlock } = useUnlock()
  const inputId = useId()
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<UnlockState>('idle')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (status === 'submitting' || password.length === 0) return
    setStatus('submitting')
    try {
      const res = await fetch('/api/unlock', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (res.ok) {
        setStatus('success')
        setPassword('')
        await applyUnlock()
      } else if (res.status === 401) {
        setStatus('invalid')
      } else {
        setStatus('error')
      }
    } catch {
      setStatus('error')
    }
  }

  const feedback = (() => {
    if (status === 'invalid')
      return {
        text: t('cockpit.intro.unlock.invalid'),
        color: 'var(--color-cockpit-hud-red)',
      }
    if (status === 'error')
      return {
        text: t('cockpit.intro.unlock.error'),
        color: 'var(--color-cockpit-hud-red)',
      }
    if (status === 'success' || unlocked)
      return { text: t('cockpit.intro.unlock.success'), color: COCKPIT_ACCENT }
    return null
  })()

  const isSubmitDisabled =
    unlocked || status === 'submitting' || password === ''

  return (
    <form onSubmit={handleSubmit}>
      <label className="cockpit-access-label" htmlFor={inputId}>
        {t('cockpit.intro.unlock.label')}
      </label>
      <div className="cockpit-access-row">
        <input
          id={inputId}
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={t('cockpit.intro.unlock.placeholder')}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            if (status !== 'idle' && status !== 'submitting') setStatus('idle')
          }}
          disabled={unlocked || status === 'submitting'}
        />
        <button
          type="submit"
          className="brand-button"
          disabled={isSubmitDisabled}
        >
          {status === 'submitting'
            ? `${t('cockpit.intro.unlock.button')}…`
            : t('cockpit.intro.unlock.button')}
        </button>
      </div>
      <p
        className="cockpit-access-hint"
        aria-live="polite"
        style={feedback ? { color: feedback.color } : undefined}
      >
        {feedback ? feedback.text : t('cockpit.intro.unlock.hint')}
      </p>
    </form>
  )
}
