import React, { useEffect, useRef, useState } from 'react'
import { useChatStore } from '../../store/chatStore'
import { useSessionStore } from '../../store/sessionStore'
import { MessageBubble } from './MessageBubble'
import { ChatInput } from '../Input/ChatInput'
import { CurrentDirPanel } from './TouchedFilesPanel'

function SessionBadge() {
  const { activeMode, activeSessionId } = useSessionStore()
  const { liveSessionId } = useChatStore()

  const displayId = liveSessionId ?? activeSessionId
  const shortId = displayId ? displayId.slice(0, 8) : ''

  let label = ''
  let color = ''

  if (activeMode === 'fork') {
    label = `Fork from ${shortId}`
    color = 'text-accent-orange'
  } else if (liveSessionId || activeMode === 'resume') {
    label = `Session ${shortId}`
    color = 'text-accent-green'
  }

  if (!label) return null

  return (
    <div className="text-xs px-4 py-1.5 border-b border-border-subtle flex items-center gap-3">
      <span className={`flex items-center gap-1.5 ${color}`}>
        <span className="w-1.5 h-1.5 rounded-full bg-current" />
        {label}
      </span>
    </div>
  )
}

export function ChatContainer() {
  const { messages, isStreaming } = useChatStore()
  const bottomRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [showScrollTop, setShowScrollTop] = useState(false)

  // Scroll to bottom whenever messages update or streaming changes
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isStreaming])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    setShowScrollTop(el.scrollTop > 400)
  }

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Show thinking indicator when streaming but no assistant message yet
  const lastMsg = messages[messages.length - 1]
  const isThinking = isStreaming && (!lastMsg || lastMsg.role === 'user')

  return (
    <div className="flex flex-col h-full bg-bg-primary relative">
      <SessionBadge />

      {/* Current directory panel */}
      <CurrentDirPanel />

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-6 py-6 relative"
      >
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-accent-purple to-accent-blue flex items-center justify-center mb-4">
              <span className="text-xl text-white font-bold">C</span>
            </div>
            <h2 className="text-xl font-semibold text-text-primary mb-2">Claude Code</h2>
            <p className="text-text-muted text-sm max-w-sm">
              Start a new conversation, or select a session from the sidebar to continue.
            </p>
          </div>
        ) : (
          <>
            {messages.map(msg => (
              <MessageBubble key={msg.uuid} message={msg} />
            ))}
            {/* Thinking indicator: shown when waiting for first token */}
            {isThinking && (
              <div className="flex justify-start mb-4">
                <div className="max-w-[85%]">
                  <div className="flex items-center gap-2 mb-1.5">
                    <div className="w-5 h-5 rounded-full bg-gradient-to-br from-accent-purple to-accent-blue flex items-center justify-center">
                      <span className="text-[10px] text-white font-bold">C</span>
                    </div>
                    <span className="text-xs text-text-muted">Claude</span>
                  </div>
                  <div className="flex items-center gap-1.5 px-3 py-2.5 bg-bg-secondary rounded-2xl rounded-tl-sm w-fit">
                    <span className="w-2 h-2 bg-text-muted rounded-full animate-bounce [animation-delay:0ms]" />
                    <span className="w-2 h-2 bg-text-muted rounded-full animate-bounce [animation-delay:160ms]" />
                    <span className="w-2 h-2 bg-text-muted rounded-full animate-bounce [animation-delay:320ms]" />
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      {/* Scroll to top button */}
      {showScrollTop && (
        <button
          onClick={scrollToTop}
          className="absolute bottom-20 right-6 z-10 w-8 h-8 rounded-full
                     bg-bg-tertiary border border-border-default shadow-lg
                     flex items-center justify-center
                     text-text-muted hover:text-text-primary hover:bg-bg-hover
                     transition-all duration-150"
          title="回到顶部"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="18 15 12 9 6 15"/>
          </svg>
        </button>
      )}

      {/* Input */}
      <div className="border-t border-border-default">
        <ChatInput />
      </div>
    </div>
  )
}
