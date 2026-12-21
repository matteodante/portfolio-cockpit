import ChatComposer from '@/components/cockpit/dock/sections/comm-chat/chat-composer'
import MessageList from '@/components/cockpit/dock/sections/comm-chat/message-list'
import { useChatStream } from '@/components/cockpit/dock/sections/comm-chat/use-chat-stream'
import type { Locale } from '@/lib/i18n/config'

export default function CommChat({ locale }: { locale: Locale }) {
  const { messages, sending, error, send } = useChatStream(locale)
  return (
    <>
      <MessageList messages={messages} onSend={send} />
      {error && (
        <p className="dock-error" role="alert">
          {error}
        </p>
      )}
      <ChatComposer sending={sending} onSend={send} />
    </>
  )
}
