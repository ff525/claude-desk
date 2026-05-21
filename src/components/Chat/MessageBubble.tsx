import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { dracula } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { atomDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { tomorrow } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { useSettings } from '../../store/settingsStore'
import type { Message } from '../../types/ipc'

const THEME_MAP: Record<string, Record<string, React.CSSProperties>> = {
  oneDark: oneDark as Record<string, React.CSSProperties>,
  vscDarkPlus: vscDarkPlus as Record<string, React.CSSProperties>,
  dracula: dracula as Record<string, React.CSSProperties>,
  atomDark: atomDark as Record<string, React.CSSProperties>,
  tomorrow: tomorrow as Record<string, React.CSSProperties>,
}

interface MessageBubbleProps {
  message: Message
}

function MarkdownRenderer({ content }: { content: string }) {
  const { codeTheme } = useSettings()
  const prismStyle = THEME_MAP[codeTheme] ?? THEME_MAP['oneDark']
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        code({ node, className, children, ...props }) {
          const match = /language-(\w+)/.exec(className || '')
          const isInline = !match
          if (isInline) {
            return (
              <code
                className="bg-bg-tertiary px-1.5 py-0.5 rounded text-accent-orange font-mono text-sm"
                {...props}
              >
                {children}
              </code>
            )
          }
          return (
            <SyntaxHighlighter
              style={prismStyle}
              language={match[1]}
              PreTag="div"
              className="!rounded-lg !my-3 !text-sm"
            >
              {String(children).replace(/\n$/, '')}
            </SyntaxHighlighter>
          )
        },
        p: ({ children }) => <p className="mb-3 last:mb-0 leading-relaxed">{children}</p>,
        ul: ({ children }) => <ul className="list-disc pl-5 mb-3 space-y-1">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-5 mb-3 space-y-1">{children}</ol>,
        li: ({ children }) => <li className="leading-relaxed">{children}</li>,
        h1: ({ children }) => <h1 className="text-xl font-bold mb-3 mt-4">{children}</h1>,
        h2: ({ children }) => <h2 className="text-lg font-semibold mb-2 mt-4">{children}</h2>,
        h3: ({ children }) => <h3 className="text-base font-semibold mb-2 mt-3">{children}</h3>,
        blockquote: ({ children }) => (
          <blockquote className="border-l-2 border-accent-blue pl-4 text-text-secondary my-3">
            {children}
          </blockquote>
        ),
        a: ({ href, children }) => (
          <a href={href} className="text-accent-blue hover:underline" target="_blank" rel="noreferrer">
            {children}
          </a>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  )
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user'

  const timeStr = message.timestamp
    ? new Date(message.timestamp).toLocaleString([], {
        month: 'numeric',
        day: 'numeric',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : ''

  if (isUser) {
    return (
      <div className="flex justify-end mb-4">
        <div className="flex flex-col items-end gap-1">
          <div className="max-w-[75%] min-w-[80px] bg-accent-blue/15 border border-accent-blue/20 rounded-2xl rounded-tr-sm px-4 py-3">
            {message.images && message.images.length > 0 && (
              <div className="flex flex-col gap-2 mb-2">
                {message.images.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`attachment ${i + 1}`}
                    className="w-full rounded-lg object-contain border border-accent-blue/20 max-h-[300px]"
                  />
                ))}
              </div>
            )}
            {message.content && (
              <p className="text-text-primary text-sm leading-relaxed whitespace-pre-wrap">
                {message.content}
              </p>
            )}
          </div>
          {timeStr && (
            <span className="text-[10px] text-text-muted px-1">{timeStr}</span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex justify-start mb-4">
      <div className="max-w-[85%]">
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-5 h-5 rounded-full bg-gradient-to-br from-accent-purple to-accent-blue flex items-center justify-center">
            <span className="text-[10px] text-white font-bold">C</span>
          </div>
          <span className="text-xs text-text-muted">Claude</span>
          {timeStr && !message.isStreaming && (
            <span className="text-[10px] text-text-muted">{timeStr}</span>
          )}
          {message.isStreaming && (
            <span className="inline-flex gap-0.5">
              <span className="w-1 h-1 bg-text-muted rounded-full animate-bounce [animation-delay:0ms]" />
              <span className="w-1 h-1 bg-text-muted rounded-full animate-bounce [animation-delay:150ms]" />
              <span className="w-1 h-1 bg-text-muted rounded-full animate-bounce [animation-delay:300ms]" />
            </span>
          )}
        </div>
        <div className="text-text-primary text-sm">
          <MarkdownRenderer content={message.content} />
        </div>
      </div>
    </div>
  )
}
