import { useEffect, useRef } from 'react'
import DockIcon from '@/components/cockpit/dock/dock-icon'
import MessageBubble from '@/components/cockpit/dock/sections/comm-chat/message-bubble'
import type { ChatMessage } from '@/components/cockpit/dock/sections/comm-chat/use-chat-stream'
import { useT } from '@/lib/i18n'

type Props = { messages: ChatMessage[]; onSend(text: string): void }

export default function MessageList({ messages, onSend }: Props) {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const lastId = messages.at(-1)?.id
  const previous = useRef<string | undefined>(undefined)
  // Leave the reader in place if they scroll back during streaming.
  // biome-ignore lint/correctness/useExhaustiveDependencies: update as tokens arrive
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (previous.current !== lastId) following.current = true
    if (following.current) el.scrollTop = el.scrollHeight
    previous.current = lastId
  }, [messages, lastId])
  return (
    <div
      className="dock-messages"
      ref={ref}
      role="log"
      aria-label={t('cockpit.sections.comm.title')}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users can scroll back through long replies
      tabIndex={0}
      onScroll={(e) => {
        const el = e.currentTarget
        following.current =
          el.scrollHeight - el.scrollTop - el.clientHeight < 50
      }}
    >
      {messages.length === 0 && (
        <div className="dock-welcome">
          <p className="dock-lead">{t('cockpit.comm.greeting')}</p>
          {([1, 2, 3] as const).map((n) => {
            const text = t(`cockpit.dock.prompt.${n}`)
            return (
              <button
                type="button"
                key={n}
                onClick={(event) => {
                  event.currentTarget
                    .closest('.dock-radio')
                    ?.querySelector('textarea')
                    ?.focus({ preventScroll: true })
                  onSend(text)
                }}
              >
                {text}
                <DockIcon name="arrow" />
              </button>
            )
          })}
        </div>
      )}
      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} />
      ))}
    </div>
  )
}
