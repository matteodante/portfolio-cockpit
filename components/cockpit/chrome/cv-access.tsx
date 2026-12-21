'use client'

import { type FormEvent, useId, useState } from 'react'
import { COCKPIT_ACCENT } from '@/lib/constants/theme'
import { type UnlockResult, useT, useUnlock } from '@/lib/i18n'

type UnlockState = 'idle' | 'submitting' | UnlockResult

export default function CvAccess() {
  const t = useT()
  const { unlocked, unlock } = useUnlock()
  const inputId = useId()
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<UnlockState>('idle')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (status === 'submitting' || password.length === 0) return
    setStatus('submitting')
    const result = await unlock(password)
    if (result === 'success') setPassword('')
    setStatus(result)
  }

  const feedback = (() => {
    if (status === 'invalid')
      return {
        text: t('cockpit.intro.unlock.invalid'),
        color: 'var(--color-cockpit-hud-red)',
      }
    if (status === 'limited' || status === 'error')
      return {
        text: t(`cockpit.intro.unlock.${status}`),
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
          maxLength={256}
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
