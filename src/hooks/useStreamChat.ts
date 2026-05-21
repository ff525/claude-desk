import { useEffect, useRef, useCallback } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { ipc } from '../bridge/ipc'
import { useChatStore } from '../store/chatStore'
import { useSessionStore } from '../store/sessionStore'
import type { StreamEvent, ImageAttachment } from '../types/ipc'

export function useStreamChat() {
  const channelIdRef = useRef<string>(uuidv4())
  const {
    addUserMessage,
    upsertAssistantChunk,
    appendStreamDelta,
    finalizeStream,
    setChannelId,
    setLiveSessionId,
    setStreaming,
    setExternalChannelId,
    clear: clearChat,
  } = useChatStore()
  const { activeMode, activeSessionId, fromSessionId, currentCwd } = useSessionStore()

  // Subscribe to stream events
  useEffect(() => {
    const unsubscribe = ipc.api.onStreamEvent((event: StreamEvent) => {
      const { externalChannelId } = useChatStore.getState()
      const isOurs = event.channelId === channelIdRef.current || event.channelId === externalChannelId
      if (!isOurs) {
        // Log unmatched events to help debug
        if (event.channelId?.startsWith('scheduler-')) {
          console.warn('[useStreamChat] scheduler event NOT matched! event.channelId:', event.channelId, 'externalChannelId:', externalChannelId, 'ours:', channelIdRef.current)
        }
        return
      }
      console.log('[useStreamChat] received event type:', event.type, 'channelId:', event.channelId)

      if (event.type === 'system') {
        const sessionId = (event.data as { session_id?: string }).session_id
        if (sessionId) {
          setLiveSessionId(sessionId)
        }
      } else if (event.type === 'assistant') {
        const data = event.data as {
          message?: { content?: Array<{ type: string; text?: string }> }
        }
        const blocks = data.message?.content ?? []
        const text = blocks
          .filter(b => b.type === 'text' && b.text)
          .map(b => b.text!)
          .join('')
        if (text) {
          upsertAssistantChunk(text)
        }
      } else if (event.type === 'stream_event') {
        // Partial streaming delta — append incremental text
        const se = event.data as { event?: { type?: string; delta?: { type?: string; text?: string } } }
        if (se.event?.type === 'content_block_delta' && se.event.delta?.type === 'text_delta' && se.event.delta.text) {
          appendStreamDelta(se.event.delta.text)
        }
      } else if (event.type === 'result') {
        const sessionId = (event.data as { session_id?: string }).session_id
        finalizeStream(sessionId)
        // Clean up externalChannelId if this was a scheduler-triggered stream
        if (event.channelId === externalChannelId) {
          setExternalChannelId(null)
        }
      } else if (event.type === 'error') {
        const errData = event.data as { error?: string }
        upsertAssistantChunk(`⚠️ Error: ${errData.error ?? 'Unknown error'}`)
        finalizeStream()
        // Clean up externalChannelId if this was a scheduler-triggered stream
        if (event.channelId === externalChannelId) {
          setExternalChannelId(null)
        }
      }
    })

    return () => { unsubscribe() }
  }, [upsertAssistantChunk, appendStreamDelta, finalizeStream, setLiveSessionId, setExternalChannelId])
  const sendMessage = useCallback(async (prompt: string, images?: ImageAttachment[]) => {
    if (!prompt.trim() && (!images || images.length === 0)) return

    addUserMessage(prompt, images?.map(img => img.dataUrl))

    const channelId = channelIdRef.current

    // Determine mode & sessionId
    const { liveSessionId } = useChatStore.getState()
    let mode = activeMode
    let sessionId: string | undefined

    if (liveSessionId) {
      // Continuing in same session (resume)
      mode = 'resume'
      sessionId = liveSessionId
    } else if (activeMode === 'resume' && activeSessionId) {
      mode = 'resume'
      sessionId = activeSessionId
    } else if (activeMode === 'fork' && fromSessionId) {
      mode = 'fork'
      sessionId = fromSessionId
    }

    try {
      await ipc.api.sendMessage({ channelId, prompt, mode, sessionId, cwd: currentCwd, images })
    } catch (err) {
      console.error('[useStreamChat] sendMessage failed:', err)
      upsertAssistantChunk(`⚠️ Failed to send message: ${err instanceof Error ? err.message : String(err)}`)
      finalizeStream()
    }
  }, [activeMode, activeSessionId, fromSessionId, currentCwd, addUserMessage])

  const abort = useCallback(() => {
    ipc.api.abortMessage(channelIdRef.current)
    finalizeStream()
  }, [finalizeStream])

  const startNewChannel = useCallback(() => {
    ipc.api.abortMessage(channelIdRef.current)
    channelIdRef.current = uuidv4()
    clearChat()
    setChannelId(channelIdRef.current)
  }, [clearChat, setChannelId])

  return { sendMessage, abort, startNewChannel }
}
