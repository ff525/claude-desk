import React, { useEffect, useState } from 'react'
import { Sidebar } from './components/Sidebar/Sidebar'
import { ChatContainer } from './components/Chat/ChatContainer'
import { SkillsPanel } from './components/Skills/SkillsPanel'
import { SchedulerPanel } from './components/Scheduler/SchedulerPanel'
import { SetupOverlay } from './components/Setup/SetupOverlay'
import { SettingsPanel } from './components/Settings/SettingsPanel'
import { useChatStore } from './store/chatStore'
import { useSessionStore } from './store/sessionStore'
import { useSettingsStore } from './store/settingsStore'
import { useSetupStatus } from './hooks/useSetupStatus'
import { ipc } from './bridge/ipc'

type RightTab = 'skills' | 'scheduler'

export function App() {
  const [rightTab, setRightTab] = useState<RightTab>('skills')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { startNewChat, loadSessions, setCwd } = useSessionStore()
  const { clear, setLiveSessionId, setExternalChannelId, setStreaming, addUserMessage, setMessages } = useChatStore()
  const { loadSettings, settings } = useSettingsStore()
  const setupStatus = useSetupStatus()
  const [setupDone, setSetupDone] = useState(false)

  // Load settings from main process once on mount
  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  // Apply defaultCwd from settings when settings become available
  useEffect(() => {
    if (settings.defaultCwd) {
      setCwd(settings.defaultCwd)
    }
  }, [settings.defaultCwd, setCwd])

  // Apply UI theme to root element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.uiTheme ?? 'dark')
  }, [settings.uiTheme])

  // Notify main process that renderer is ready (belt-and-suspenders alongside did-finish-load timer)
  useEffect(() => {
    ipc.api.notifyRendererReady().catch(() => {
      // Ignore — main process uses did-finish-load as primary ready signal
    })
  }, [])

  // Refresh sidebar when a scheduled task writes a new history entry
  useEffect(() => {
    const unsub = ipc.api.onHistoryUpdated(() => {
      loadSessions()
    })
    return () => { unsub() }
  }, [loadSessions])

  // Handle scheduled task triggers from main process
  useEffect(() => {
    const unsub = ipc.api.onSchedulerTriggered(async ({ task, channelId, existingSessionId }) => {
      console.log('[App] onSchedulerTriggered, task:', task.name, 'channelId:', channelId, 'existingSession:', existingSessionId)

      // Switch to the task's dedicated session view
      startNewChat()

      // Register channelId BEFORE any awaits so stream events are never missed.
      setExternalChannelId(channelId)
      setStreaming(true)

      if (existingSessionId) {
        // Resume: load the full history so the user sees all previous runs
        const messages = await ipc.api.loadSessionMessages(existingSessionId)
        setMessages(messages)
        setLiveSessionId(existingSessionId)
      } else {
        // Bug #1 fix: clear() atomically preserves channelId instead of two-step clear()+setExternalChannelId()
        clear(channelId)
      }

      // Add a virtual user message for this run
      addUserMessage(`[Scheduled] ${task.name}: ${task.prompt}`)

      // Switch to scheduler tab
      setRightTab('scheduler')

      // Bug #3 fix: signal main process that externalChannelId is set; main will then spawn CLI
      // This replaces the hardcoded 500ms delay with a proper handshake.
      ipc.api.notifySchedulerReady(channelId)

      // After the run, capture the session ID so future runs resume this conversation.
      // Bug #2 fix: cleanup on both 'result' and 'error' paths, plus a 10-minute safety timeout.
      let streamCleaned = false
      let streamCleanupTimer: ReturnType<typeof setTimeout> | null = null

      const cleanupStreamListener = () => {
        if (streamCleaned) return
        streamCleaned = true
        if (streamCleanupTimer) clearTimeout(streamCleanupTimer)
        streamEventUnsub()
      }

      const streamEventUnsub = ipc.api.onStreamEvent((event) => {
        if (event.channelId !== channelId) return
        if (event.type === 'result') {
          const sessionId = (event.data as { session_id?: string }).session_id
          if (sessionId) {
            ipc.api.setTaskSession(task.id, sessionId).catch(() => {})
          }
          cleanupStreamListener()
        } else if (event.type === 'error') {
          cleanupStreamListener()
        }
      })

      // Fallback: clean up after 10 minutes in case CLI crashes without emitting result/error
      streamCleanupTimer = setTimeout(cleanupStreamListener, 10 * 60 * 1000)

      console.log('[App] externalChannelId set to:', channelId)
    })
    return () => { unsub() }
  }, [startNewChat, clear, setMessages, addUserMessage, setLiveSessionId, setExternalChannelId, setStreaming])

  return (
    <>
      {!setupDone && (
        <SetupOverlay
          phase={setupStatus.phase}
          logs={setupStatus.logs}
          errorMsg={setupStatus.errorMsg}
          retry={setupStatus.retry}
          onFaded={() => setSetupDone(true)}
        />
      )}
      <SettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen} />
      <div className="flex flex-col h-screen w-screen bg-bg-primary text-text-primary overflow-hidden">
      {/* Drag region */}
      <div
        className="flex-shrink-0 h-10 w-full"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      />

      {/* Three-column body */}
      <div className="flex flex-1 min-h-0">
        {/* Left Sidebar */}
        <div className="w-[220px] flex-shrink-0">
          <Sidebar />
        </div>

        {/* Main chat area */}
        <div className="flex-1 min-w-0">
          <ChatContainer />
        </div>

        {/* Right panel with tabs */}
        <div className="w-[260px] flex-shrink-0 flex flex-col bg-bg-secondary border-l border-border-default">
          {/* Tab bar */}
          <div className="flex border-b border-border-subtle flex-shrink-0">
            <button
              onClick={() => setRightTab('skills')}
              className={`flex-1 px-3 py-2.5 text-xs font-medium transition-colors ${
                rightTab === 'skills'
                  ? 'text-text-primary border-b-2 border-accent-blue'
                  : 'text-text-muted hover:text-text-secondary'
              }`}
            >
              Skills
            </button>
            <button
              onClick={() => setRightTab('scheduler')}
              className={`flex-1 px-3 py-2.5 text-xs font-medium transition-colors relative ${
                rightTab === 'scheduler'
                  ? 'text-text-primary border-b-2 border-accent-blue'
                  : 'text-text-muted hover:text-text-secondary'
              }`}
            >
              Tasks
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="px-3 py-2.5 text-text-muted hover:text-text-primary transition-colors"
              title="设置"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3"/>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
              </svg>
            </button>
          </div>

          {/* Panel content */}
          <div className="flex-1 min-h-0 overflow-hidden">
            {rightTab === 'skills' ? <SkillsPanel headerless /> : <SchedulerPanel />}
          </div>
        </div>
      </div>
    </div>
    </>
  )
}
