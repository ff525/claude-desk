import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '../src/types/ipc'
import type {
  SessionSummary,
  Message,
  StreamEvent,
  CliSendPayload,
  SkillTogglePayload,
  SkillSavePayload,
  SetupStatus,
  InstallProgressEvent,
  InstallDoneEvent,
} from '../src/types/ipc'
import type { Skill } from '../src/types/skill'
import type { ScheduledTask } from '../src/types/scheduler'
import type { AppSettings } from '../src/types/settings'

const api = {
  // History
  listSessions: (): Promise<SessionSummary[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.HISTORY_LIST),

  loadSessionMessages: (sessionId: string): Promise<Message[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.HISTORY_LOAD_SESSION, sessionId),

  loadSessionFiles: (sessionId: string): Promise<string[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.HISTORY_FILES, sessionId),

  // CLI
  sendMessage: (payload: CliSendPayload): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.CLI_SEND, payload),

  abortMessage: (channelId: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.CLI_ABORT, channelId),

  onStreamEvent: (callback: (event: StreamEvent) => void) => {
    const handler = (_: Electron.IpcRendererEvent, event: StreamEvent) => callback(event)
    ipcRenderer.on(IPC_CHANNELS.CLI_STREAM_EVENT, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.CLI_STREAM_EVENT, handler)
  },

  // Skills
  listSkills: (): Promise<Skill[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.SKILLS_LIST),

  toggleSkill: (payload: SkillTogglePayload): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SKILLS_TOGGLE, payload),

  saveSkill: (payload: SkillSavePayload): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SKILLS_SAVE, payload),

  deleteSkill: (name: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SKILLS_DELETE, name),

  // Dialog
  openFolderDialog: (): Promise<string | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.DIALOG_OPEN_FOLDER),

  // Filesystem
  listDirectory: (dirPath: string): Promise<{ name: string; isDirectory: boolean; path: string }[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.FS_LIST_DIR, dirPath),

  createDirectory: (dirPath: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.FS_CREATE_DIR, dirPath),

  // Scheduler
  listTasks: (): Promise<ScheduledTask[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_LIST),

  saveTask: (task: Omit<ScheduledTask, 'id' | 'createdAt'> & { id?: string }): Promise<ScheduledTask> =>
    ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_SAVE, task),

  deleteTask: (id: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_DELETE, id),

  toggleTask: (id: string, enabled: boolean): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_TOGGLE, { id, enabled }),

  setTaskSession: (taskId: string, sessionId: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_SET_SESSION, { taskId, sessionId }),

  runTaskNow: (id: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_RUN_NOW, id),

  onSchedulerTriggered: (callback: (payload: { task: ScheduledTask; channelId: string; existingSessionId: string | null }) => void) => {
    const handler = (_: Electron.IpcRendererEvent, payload: { task: ScheduledTask; channelId: string; existingSessionId: string | null }) => callback(payload)
    ipcRenderer.on(IPC_CHANNELS.SCHEDULER_TRIGGERED, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.SCHEDULER_TRIGGERED, handler)
  },

  onHistoryUpdated: (callback: () => void) => {
    const handler = () => callback()
    ipcRenderer.on(IPC_CHANNELS.HISTORY_UPDATED, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.HISTORY_UPDATED, handler)
  },

  notifySchedulerReady: (channelId: string): void => {
    ipcRenderer.send(IPC_CHANNELS.SCHEDULER_READY, channelId)
  },

  // Settings
  getSettings: (): Promise<AppSettings> =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),

  setSettings: (partial: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SET, partial),

  notifyRendererReady: (): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.RENDERER_READY),

  // Setup / environment detection
  getSetupStatus: (): Promise<SetupStatus> =>
    ipcRenderer.invoke(IPC_CHANNELS.SETUP_STATUS),

  installCli: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.SETUP_INSTALL_CLI),

  onInstallProgress: (callback: (event: InstallProgressEvent) => void) => {
    const handler = (_: Electron.IpcRendererEvent, data: InstallProgressEvent) => callback(data)
    ipcRenderer.on(IPC_CHANNELS.SETUP_INSTALL_PROGRESS, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.SETUP_INSTALL_PROGRESS, handler)
  },

  onInstallDone: (callback: (event: InstallDoneEvent) => void) => {
    const handler = (_: Electron.IpcRendererEvent, data: InstallDoneEvent) => callback(data)
    ipcRenderer.on(IPC_CHANNELS.SETUP_INSTALL_DONE, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.SETUP_INSTALL_DONE, handler)
  },
}

contextBridge.exposeInMainWorld('electronAPI', api)
contextBridge.exposeInMainWorld('electronEnv', {
  HOME: process.env['HOME'] || '',
})

export type ElectronAPI = typeof api
