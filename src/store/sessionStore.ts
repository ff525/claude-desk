import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type { SessionSummary, Message } from '../types/ipc'
import type { SessionMode } from '../types/session'
import { ipc } from '../bridge/ipc'

interface SessionState {
  sessions: SessionSummary[]
  searchQuery: string
  activeSessionId: string | null
  activeMode: SessionMode
  fromSessionId: string | null
  isLoadingHistory: boolean
  currentCwd: string

  // Actions
  loadSessions: () => Promise<void>
  setSearchQuery: (q: string) => void
  selectSession: (sessionId: string, mode: SessionMode, fromId?: string, cwd?: string) => void
  startNewChat: () => void
  setCwd: (cwd: string) => void
}

export const useSessionStore = create<SessionState>()(
  immer((set, get) => ({
    sessions: [],
    searchQuery: '',
    activeSessionId: null,
    activeMode: 'new',
    fromSessionId: null,
    isLoadingHistory: false,
    currentCwd: (window as any).electronEnv?.HOME || process.env['HOME'] || '/tmp',

    loadSessions: async () => {
      set(s => { s.isLoadingHistory = true })
      try {
        const sessions = await ipc.api.listSessions()
        set(s => {
          s.sessions = sessions
          // Default cwd to the most recent session's cwd
          if (!s.activeSessionId && sessions.length > 0) {
            const recentCwd = sessions[0].cwd
            if (recentCwd) s.currentCwd = recentCwd
          }
        })
      } finally {
        set(s => { s.isLoadingHistory = false })
      }
    },

    setSearchQuery: (q) => set(s => { s.searchQuery = q }),

    selectSession: (sessionId, mode, fromId, cwd) => {
      set(s => {
        s.activeSessionId = sessionId
        s.activeMode = mode
        s.fromSessionId = fromId ?? null
        if (cwd) s.currentCwd = cwd
      })
    },

    startNewChat: () => {
      set(s => {
        s.activeSessionId = null
        s.activeMode = 'new'
        s.fromSessionId = null
      })
    },

    setCwd: (cwd) => set(s => { s.currentCwd = cwd }),
  }))
)

// Derived: filtered sessions
export function useFilteredSessions() {
  const { sessions, searchQuery } = useSessionStore()
  if (!searchQuery.trim()) return sessions
  const q = searchQuery.toLowerCase()
  return sessions.filter(s => s.display.toLowerCase().includes(q))
}
