import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { v4 as uuidv4 } from 'uuid'
import type { Message } from '../types/ipc'

interface ChatState {
  messages: Message[]
  isStreaming: boolean
  currentChannelId: string | null
  liveSessionId: string | null  // sessionId assigned by CLI after first message
  touchedFiles: string[]
  externalChannelId: string | null  // for scheduler-triggered chats

  // Actions
  setMessages: (messages: Message[]) => void
  addUserMessage: (content: string, images?: string[]) => string  // returns uuid
  upsertAssistantChunk: (content: string) => void
  appendStreamDelta: (delta: string) => void
  finalizeStream: (sessionId?: string) => void
  setStreaming: (v: boolean) => void
  setTouchedFiles: (files: string[]) => void
  clear: (preserveExternalChannelId?: string) => void
  setChannelId: (id: string) => void
  setLiveSessionId: (id: string) => void
  setExternalChannelId: (id: string | null) => void
}

export const useChatStore = create<ChatState>()(
  immer((set) => ({
    messages: [],
    isStreaming: false,
    currentChannelId: null,
    liveSessionId: null,
    touchedFiles: [],
    externalChannelId: null,

    setMessages: (messages) => set(s => { s.messages = messages }),

    addUserMessage: (content, images?) => {
      const uuid = uuidv4()
      set(s => {
        s.messages.push({
          uuid,
          parentUuid: s.messages.length > 0 ? s.messages[s.messages.length - 1].uuid : null,
          role: 'user',
          content,
          images,
          timestamp: Date.now(),
        })
        s.isStreaming = true
      })
      return uuid
    },

    upsertAssistantChunk: (content) => {
      set(s => {
        const last = s.messages[s.messages.length - 1]
        if (last && last.role === 'assistant' && last.isStreaming) {
          // stream-json returns cumulative text — replace, not append
          last.content = content
        } else {
          s.messages.push({
            uuid: uuidv4(),
            parentUuid: s.messages.length > 0 ? s.messages[s.messages.length - 1].uuid : null,
            role: 'assistant',
            content,
            timestamp: Date.now(),
            isStreaming: true,
          })
        }
      })
    },

    appendStreamDelta: (delta) => {
      set(s => {
        const last = s.messages[s.messages.length - 1]
        if (last && last.role === 'assistant' && last.isStreaming) {
          last.content += delta
        } else {
          s.messages.push({
            uuid: uuidv4(),
            parentUuid: s.messages.length > 0 ? s.messages[s.messages.length - 1].uuid : null,
            role: 'assistant',
            content: delta,
            timestamp: Date.now(),
            isStreaming: true,
          })
        }
      })
    },

    finalizeStream: (sessionId) => {
      set(s => {
        const last = s.messages[s.messages.length - 1]
        if (last?.isStreaming) {
          last.isStreaming = false
        }
        s.isStreaming = false
        if (sessionId) s.liveSessionId = sessionId
      })
    },

    setStreaming: (v) => set(s => { s.isStreaming = v }),

    setTouchedFiles: (files) => set(s => { s.touchedFiles = files }),

    clear: (preserveExternalChannelId?: string) => set(s => {
      s.messages = []
      s.isStreaming = false
      s.currentChannelId = null
      s.liveSessionId = null
      s.touchedFiles = []
      s.externalChannelId = preserveExternalChannelId ?? null
    }),

    setChannelId: (id) => set(s => { s.currentChannelId = id }),

    setLiveSessionId: (id) => set(s => { s.liveSessionId = id }),

    setExternalChannelId: (id) => set(s => { s.externalChannelId = id }),
  }))
)
