import { useState } from 'react'
import DockIcon from '@/components/cockpit/dock/dock-icon'
import { CHAT_MAX_MESSAGE_LENGTH } from '@/lib/ai/limits'
import { useT } from '@/lib/i18n'

type Props = { sending: boolean; onSend(text: string): void }

export default function ChatComposer({ sending, onSend }: Props) {
  const t = useT()
  const [input, setInput] = useState('')
  const ready = !sending && !!input.trim()
  const submit = () => {
    if (!ready) return
    onSend(input)
    setInput('')
  }
  return (
    <form
      className="dock-composer"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <div>
        <textarea
          value={input}
          onChange={(e) =>
            setInput(e.target.value.slice(0, CHAT_MAX_MESSAGE_LENGTH))
          }
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault()
              submit()
            }
          }}
          aria-label={t('cockpit.comm.placeholder')}
          placeholder={t('cockpit.comm.placeholder')}
          rows={2}
          maxLength={CHAT_MAX_MESSAGE_LENGTH}
        />
        <button
          className="brand-button"
          type="submit"
          disabled={!ready}
          aria-busy={sending}
          aria-label={t('cockpit.comm.send')}
        >
          <DockIcon name="send" size={22} />
        </button>
      </div>
      <p>
        <span>{t('cockpit.dock.chatHint')}</span>
        <span>
          {input.length} / {CHAT_MAX_MESSAGE_LENGTH}
        </span>
      </p>
    </form>
  )
}
