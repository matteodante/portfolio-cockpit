import type { Route } from 'next'
import Link from 'next/link'
import ReactMarkdown, { type Components } from 'react-markdown'
import type { ChatMessage } from '@/components/cockpit/dock/sections/comm-chat/use-chat-stream'
import { useT } from '@/lib/i18n'

const components: Components = {
  a: ({ href, children }) =>
    href ? (
      <Link
        prefetch={false}
        href={href as Route}
        target="_blank"
        rel="noopener noreferrer"
      >
        {children}
      </Link>
    ) : (
      <span>{children}</span>
    ),
  h1: 'h3',
  h2: 'h3',
}

export default function MessageBubble({ message }: { message: ChatMessage }) {
  const t = useT()
  const isUser = message.role === 'user'
  return (
    <div className="dock-message" data-author={message.role}>
      <strong>
        {t(isUser ? 'cockpit.dock.you' : 'cockpit.sections.comm.title')}
      </strong>
      {isUser ? (
        <p>{message.content}</p>
      ) : (
        <ReactMarkdown components={components}>
          {message.content || t('cockpit.comm.thinking')}
        </ReactMarkdown>
      )}
    </div>
  )
}
