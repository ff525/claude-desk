export interface SessionSummary {
  sessionId: string
  display: string
  timestamp: number
  project: string
  filePath?: string
}

export interface Message {
  uuid: string
  parentUuid: string | null
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  isStreaming?: boolean
}

export type SessionMode = 'new' | 'resume' | 'fork'

export interface ActiveSession {
  sessionId: string
  mode: SessionMode
  fromSessionId?: string
  display: string
}
