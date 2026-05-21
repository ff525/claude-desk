import { ipcMain, BrowserWindow, dialog } from 'electron'
import * as fs from 'fs'
import * as path from 'path'
import { IPC_CHANNELS } from '../../src/types/ipc'
import { historyService } from '../services/HistoryService'
import { cliService } from '../services/CliService'
import { skillsService } from '../services/SkillsService'
import { schedulerService } from '../services/SchedulerService'
import { setupService } from '../services/SetupService'
import { settingsService } from '../services/SettingsService'
import { PATHS } from '../utils/paths'
import type { CliSendPayload, SkillTogglePayload, SkillSavePayload } from '../../src/types/ipc'
import type { ScheduledTask } from '../../src/types/scheduler'
import type { AppSettings } from '../../src/types/settings'

// Payload type for task-triggered event (extended with cli args)
interface TaskTriggeredPayload {
  task: ScheduledTask
  channelId: string
  taskCwd?: string
  taskPrompt: string
  taskSessionId?: string  // existing session to resume, if any
}

/** Append one entry to history.jsonl so scheduled-task sessions appear in the sidebar */
function appendHistoryEntry(entry: { display: string; timestamp: number; project: string; sessionId: string; taskId?: string }) {
  try {
    fs.mkdirSync(path.dirname(PATHS.historyFile), { recursive: true })
    const line = JSON.stringify({ ...entry, pastedContents: {} }) + '\n'
    fs.appendFileSync(PATHS.historyFile, line, 'utf-8')
    console.log('[IPC] Appended history entry for session', entry.sessionId)
  } catch (err) {
    console.error('[IPC] Failed to append history entry:', err)
  }
}

export function registerIpcHandlers(win: BrowserWindow) {
  // ── Renderer Ready + Pending Scheduler Queue ──────────────────────────────
  // Tasks that fire before renderer is ready are queued here.
  // IMPORTANT: CLI is only spawned AFTER renderer is ready, so stream events
  // are never emitted before the renderer has registered its channelId listener.
  const pendingTriggers: Array<TaskTriggeredPayload> = []
  let rendererReady = false

  // Send trigger to renderer then spawn CLI only after renderer confirms externalChannelId is set (Bug #3 fix)
  const dispatchTrigger = (payload: TaskTriggeredPayload) => {
    console.log('[IPC] Dispatching trigger to renderer, channelId:', payload.channelId)
    win.webContents.send(IPC_CHANNELS.SCHEDULER_TRIGGERED, {
      task: payload.task,
      channelId: payload.channelId,
      existingSessionId: payload.taskSessionId ?? null,
    })
    if (!win.isDestroyed() && settingsService.get().showWindowOnSchedulerTrigger) { win.show(); win.focus() }

    let spawned = false
    const spawnCli = () => {
      if (spawned) return
      spawned = true
      console.log('[IPC] Spawning CLI for scheduler task, channelId:', payload.channelId,
        payload.taskSessionId ? `(resuming session ${payload.taskSessionId})` : '(new session)')
      const mode = payload.taskSessionId ? 'resume' : 'new'
      cliService.send(payload.channelId, payload.taskPrompt, mode, payload.taskSessionId, payload.taskCwd)

      // Listen for the result event on this channel to capture session_id and write history
      const onStreamEvent = (event: any) => {
        if (event.channelId !== payload.channelId) return
        if (event.type === 'result') {
          const sessionId = event.data?.session_id as string | undefined
          if (sessionId) {
            // Persist session binding so future runs resume the same conversation
            schedulerService.setTaskSession(payload.task.id, sessionId)
            // Write a history.jsonl entry so the session appears in the sidebar
            appendHistoryEntry({
              display: `[${payload.task.name}] ${payload.taskPrompt.slice(0, 80)}`,
              timestamp: Date.now(),
              project: payload.taskCwd || '',
              sessionId,
              taskId: payload.task.id,
            })
            // Notify renderer to refresh sidebar
            if (!win.isDestroyed()) {
              win.webContents.send(IPC_CHANNELS.HISTORY_UPDATED)
            }
          }
          cliService.removeListener('stream-event', onStreamEvent)
        } else if (event.type === 'error') {
          // Bug #4 fix: clean up listener on error path too
          cliService.removeListener('stream-event', onStreamEvent)
        }
      }
      cliService.on('stream-event', onStreamEvent)
    }

    // Bug #3 fix: wait for renderer to confirm externalChannelId is set via SCHEDULER_READY
    const readyHandler = (_event: any, readyChannelId: string) => {
      if (readyChannelId !== payload.channelId) return
      clearTimeout(fallbackTimer)
      console.log('[IPC] Renderer confirmed SCHEDULER_READY for channelId:', readyChannelId)
      spawnCli()
    }
    ipcMain.once(IPC_CHANNELS.SCHEDULER_READY, readyHandler)

    // Fallback: if renderer doesn't respond within 2s, spawn anyway
    const fallbackTimer = setTimeout(() => {
      ipcMain.removeListener(IPC_CHANNELS.SCHEDULER_READY, readyHandler)
      console.warn('[IPC] Renderer did not send SCHEDULER_READY for', payload.channelId, '— spawning anyway')
      spawnCli()
    }, 2000)
  }

  const flushPendingTriggers = () => {
    console.log('[IPC] Flushing', pendingTriggers.length, 'pending triggers')
    while (pendingTriggers.length > 0) {
      const item = pendingTriggers.shift()!
      console.log('[IPC] Flushing pending trigger:', item.channelId)
      dispatchTrigger(item)
    }
  }

  const markRendererReady = () => {
    if (!rendererReady) {
      console.log('[IPC] Marking renderer ready, pending:', pendingTriggers.length)
      rendererReady = true
      flushPendingTriggers()
    }
  }

  // Mark renderer ready 2 seconds after page finishes loading (gives React time to mount)
  win.webContents.on('did-finish-load', () => {
    console.log('[IPC] did-finish-load, will mark renderer ready in 2s')
    setTimeout(markRendererReady, 2000)
  })

  // Also accept explicit ready signal from renderer (belt-and-suspenders)
  ipcMain.removeHandler(IPC_CHANNELS.RENDERER_READY)
  ipcMain.handle(IPC_CHANNELS.RENDERER_READY, () => {
    console.log('[IPC] Renderer ready signal received explicitly, pending:', pendingTriggers.length)
    markRendererReady()
    return { ok: true }
  })
  // ── History ──────────────────────────────────────────────────────────────
  ipcMain.removeHandler(IPC_CHANNELS.HISTORY_LIST)
  ipcMain.handle(IPC_CHANNELS.HISTORY_LIST, async () => {
    return historyService.listSessions()
  })

  ipcMain.removeHandler(IPC_CHANNELS.HISTORY_LOAD_SESSION)
  ipcMain.handle(IPC_CHANNELS.HISTORY_LOAD_SESSION, async (_event, sessionId: string) => {
    return historyService.loadSessionMessages(sessionId)
  })

  ipcMain.removeHandler(IPC_CHANNELS.HISTORY_FILES)
  ipcMain.handle(IPC_CHANNELS.HISTORY_FILES, async (_event, sessionId: string) => {
    return historyService.loadSessionFiles(sessionId)
  })

  // ── CLI ───────────────────────────────────────────────────────────────────
  // Track user-initiated channels so we can write history when the result arrives
  const userChannelMeta = new Map<string, { prompt: string; cwd?: string }>()

  ipcMain.removeHandler(IPC_CHANNELS.CLI_SEND)
  ipcMain.handle(IPC_CHANNELS.CLI_SEND, async (_event, payload: CliSendPayload) => {
    const { channelId, prompt, mode, sessionId, cwd, images } = payload
    // Record metadata so we can write history on result
    userChannelMeta.set(channelId, { prompt, cwd })
    cliService.send(channelId, prompt, mode, sessionId, cwd, images)
    return { ok: true }
  })

  ipcMain.removeHandler(IPC_CHANNELS.CLI_ABORT)
  ipcMain.handle(IPC_CHANNELS.CLI_ABORT, async (_event, channelId: string) => {
    userChannelMeta.delete(channelId)
    cliService.abort(channelId)
    return { ok: true }
  })

  // Forward stream events to renderer; also write history for user-initiated chats
  cliService.removeAllListeners('stream-event')
  cliService.on('stream-event', (event) => {
    if (!win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.CLI_STREAM_EVENT, event)
    }

    // When a user-initiated stream finishes, persist the session to history.jsonl
    if (event.type === 'result') {
      const meta = userChannelMeta.get(event.channelId)
      if (meta) {
        userChannelMeta.delete(event.channelId)
        const sessionId = (event.data as { session_id?: string }).session_id
        if (sessionId) {
          const display = meta.prompt.trim().slice(0, 80) || '(no message)'
          appendHistoryEntry({
            display,
            timestamp: Date.now(),
            project: meta.cwd || '',
            sessionId,
          })
          if (!win.isDestroyed()) {
            win.webContents.send(IPC_CHANNELS.HISTORY_UPDATED)
          }
        }
      }
    }
  })

  // ── Skills ────────────────────────────────────────────────────────────────
  ipcMain.removeHandler(IPC_CHANNELS.SKILLS_LIST)
  ipcMain.handle(IPC_CHANNELS.SKILLS_LIST, async () => {
    return skillsService.listSkills()
  })

  ipcMain.removeHandler(IPC_CHANNELS.SKILLS_TOGGLE)
  ipcMain.handle(IPC_CHANNELS.SKILLS_TOGGLE, async (_event, payload: SkillTogglePayload) => {
    await skillsService.toggleSkill(payload.name, payload.enabled)
    return { ok: true }
  })

  ipcMain.removeHandler(IPC_CHANNELS.SKILLS_SAVE)
  ipcMain.handle(IPC_CHANNELS.SKILLS_SAVE, async (_event, payload: SkillSavePayload) => {
    await skillsService.saveSkill(payload.name, payload.content)
    return { ok: true }
  })

  ipcMain.removeHandler(IPC_CHANNELS.SKILLS_DELETE)
  ipcMain.handle(IPC_CHANNELS.SKILLS_DELETE, async (_event, name: string) => {
    await skillsService.deleteSkill(name)
    return { ok: true }
  })

  // ── Dialog ────────────────────────────────────────────────────────────────
  ipcMain.removeHandler(IPC_CHANNELS.DIALOG_OPEN_FOLDER)
  ipcMain.handle(IPC_CHANNELS.DIALOG_OPEN_FOLDER, async () => {
    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
      title: '选择工作目录',
    })
    return result.canceled ? null : result.filePaths[0]
  })

  // ── Filesystem ────────────────────────────────────────────────────────────
  ipcMain.removeHandler(IPC_CHANNELS.FS_LIST_DIR)
  ipcMain.handle(IPC_CHANNELS.FS_LIST_DIR, async (_event, dirPath: string) => {
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true })
      return entries
        .filter(e => !e.name.startsWith('.'))
        .map(e => ({
          name: e.name,
          isDirectory: e.isDirectory(),
          path: path.join(dirPath, e.name),
        }))
        .sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
          return a.name.localeCompare(b.name)
        })
    } catch {
      return []
    }
  })

  ipcMain.removeHandler(IPC_CHANNELS.FS_CREATE_DIR)
  ipcMain.handle(IPC_CHANNELS.FS_CREATE_DIR, async (_event, dirPath: string) => {
    try {
      fs.mkdirSync(dirPath, { recursive: true })
      return { ok: true }
    } catch (err: any) {
      return { ok: false, error: err.message }
    }
  })

  // ── Scheduler ─────────────────────────────────────────────────────────────
  ipcMain.removeHandler(IPC_CHANNELS.SCHEDULER_LIST)
  ipcMain.handle(IPC_CHANNELS.SCHEDULER_LIST, async () => {
    return schedulerService.listTasks()
  })

  ipcMain.removeHandler(IPC_CHANNELS.SCHEDULER_SAVE)
  ipcMain.handle(IPC_CHANNELS.SCHEDULER_SAVE, async (_event, task: Omit<ScheduledTask, 'id' | 'createdAt'> & { id?: string }) => {
    return schedulerService.saveTask(task)
  })

  ipcMain.removeHandler(IPC_CHANNELS.SCHEDULER_DELETE)
  ipcMain.handle(IPC_CHANNELS.SCHEDULER_DELETE, async (_event, id: string) => {
    schedulerService.deleteTask(id)
    return { ok: true }
  })

  ipcMain.removeHandler(IPC_CHANNELS.SCHEDULER_TOGGLE)
  ipcMain.handle(IPC_CHANNELS.SCHEDULER_TOGGLE, async (_event, payload: { id: string; enabled: boolean }) => {
    schedulerService.toggleTask(payload.id, payload.enabled)
    return { ok: true }
  })

  ipcMain.removeHandler(IPC_CHANNELS.SCHEDULER_SET_SESSION)
  ipcMain.handle(IPC_CHANNELS.SCHEDULER_SET_SESSION, async (_event, payload: { taskId: string; sessionId: string }) => {
    schedulerService.setTaskSession(payload.taskId, payload.sessionId)
    return { ok: true }
  })

  ipcMain.removeHandler(IPC_CHANNELS.SCHEDULER_RUN_NOW)
  ipcMain.handle(IPC_CHANNELS.SCHEDULER_RUN_NOW, async (_event, id: string) => {
    schedulerService.runTaskNow(id)
    return { ok: true }
  })

  // Forward task-triggered events to renderer (so it can open a new session)
  // Remove any existing listeners first to prevent duplicate fires on hot reload
  schedulerService.removeAllListeners('task-triggered')
  schedulerService.on('task-triggered', (payload: TaskTriggeredPayload) => {
    if (win.isDestroyed()) return
    if (rendererReady) {
      console.log('[IPC] Renderer ready — dispatching trigger immediately, channelId:', payload.channelId)
      dispatchTrigger(payload)
    } else {
      console.log('[IPC] Renderer not ready, queuing trigger, channelId:', payload.channelId)
      pendingTriggers.push(payload)
    }
  })

  // ── Settings ──────────────────────────────────────────────────────────────
  ipcMain.removeHandler(IPC_CHANNELS.SETTINGS_GET)
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => settingsService.get())

  ipcMain.removeHandler(IPC_CHANNELS.SETTINGS_SET)
  ipcMain.handle(IPC_CHANNELS.SETTINGS_SET, (_event, partial: Partial<AppSettings>) => {
    return settingsService.set(partial)
  })

  // ── Setup / Environment Detection ─────────────────────────────────────────
  ipcMain.removeHandler(IPC_CHANNELS.SETUP_STATUS)
  ipcMain.handle(IPC_CHANNELS.SETUP_STATUS, () => setupService.check())

  ipcMain.removeHandler(IPC_CHANNELS.SETUP_INSTALL_CLI)
  ipcMain.handle(IPC_CHANNELS.SETUP_INSTALL_CLI, () => { setupService.installCli() })

  // Forward install progress / done events to renderer
  setupService.removeAllListeners('install-progress')
  setupService.on('install-progress', (line: string) => {
    if (!win.isDestroyed()) win.webContents.send(IPC_CHANNELS.SETUP_INSTALL_PROGRESS, { line })
  })

  setupService.removeAllListeners('install-done')
  setupService.on('install-done', (data: { success: boolean; error?: string }) => {
    if (!win.isDestroyed()) win.webContents.send(IPC_CHANNELS.SETUP_INSTALL_DONE, data)
  })
}
