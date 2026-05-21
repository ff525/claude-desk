// IPC channel type contracts - single source of truth

export interface SessionSummary {
  sessionId: string
  display: string
  timestamp: number
  project: string
  filePath?: string
  cwd?: string
}

export interface ImageAttachment {
  dataUrl: string   // data:image/png;base64,...
  mimeType: string  // image/png | image/jpeg | image/gif | image/webp
}

export interface Message {
  uuid: string
  parentUuid: string | null
  role: 'user' | 'assistant'
  content: string
  images?: string[]  // base64 data URLs，用于 UI 渲染
  timestamp: number
  isStreaming?: boolean
}

export interface Skill {
  name: string
  content: string
  enabled: boolean
}

// Stream event types from CLI
export type StreamEventType = 'system' | 'assistant' | 'stream_event' | 'result' | 'error'

export interface StreamEvent {
  type: StreamEventType
  channelId: string
  data: Record<string, unknown>
}

// IPC channel names
export const IPC_CHANNELS = {
  // History
  HISTORY_LIST: 'history:list',
  HISTORY_LOAD_SESSION: 'history:load-session',
  HISTORY_FILES: 'history:files',

  // CLI
  CLI_SEND: 'cli:send',
  CLI_ABORT: 'cli:abort',
  CLI_STREAM_EVENT: 'cli:stream-event',

  // Skills
  SKILLS_LIST: 'skills:list',
  SKILLS_SAVE: 'skills:save',
  SKILLS_TOGGLE: 'skills:toggle',
  SKILLS_DELETE: 'skills:delete',

  // Dialog
  DIALOG_OPEN_FOLDER: 'dialog:open-folder',

  // Filesystem
  FS_LIST_DIR: 'fs:list-dir',
  FS_CREATE_DIR: 'fs:create-dir',

  // Scheduler
  SCHEDULER_LIST: 'scheduler:list',
  SCHEDULER_SAVE: 'scheduler:save',
  SCHEDULER_DELETE: 'scheduler:delete',
  SCHEDULER_TOGGLE: 'scheduler:toggle',
  SCHEDULER_SET_SESSION: 'scheduler:set-session',
  SCHEDULER_RUN_NOW: 'scheduler:run-now',
  SCHEDULER_TRIGGERED: 'scheduler:triggered',
  SCHEDULER_READY: 'scheduler:ready',
  HISTORY_UPDATED: 'history:updated',
  RENDERER_READY: 'renderer:ready',

  // Setup / environment detection
  SETUP_STATUS: 'setup:status',
  SETUP_INSTALL_CLI: 'setup:install-cli',
  SETUP_INSTALL_PROGRESS: 'setup:install-progress',
  SETUP_INSTALL_DONE: 'setup:install-done',
  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
} as const

// IPC invoke payloads
export interface CliSendPayload {
  channelId: string
  prompt: string
  mode: 'new' | 'resume' | 'fork'
  sessionId?: string
  cwd?: string
  images?: ImageAttachment[]
}

export interface SkillTogglePayload {
  name: string
  enabled: boolean
}

export interface SkillSavePayload {
  name: string
  content: string
}

// Setup / environment detection
export interface SetupStatus {
  nodeInstalled: boolean
  nodeVersion?: string
  claudeInstalled: boolean
}

export interface InstallProgressEvent {
  line: string
}

export interface InstallDoneEvent {
  success: boolean
  error?: string
}
