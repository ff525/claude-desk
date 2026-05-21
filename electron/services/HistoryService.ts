import * as fs from 'fs'
import * as path from 'path'
import { PATHS } from '../utils/paths'
import { readJsonlFile } from '../utils/jsonl'
import type { SessionSummary, Message } from '../../src/types/ipc'

interface HistoryEntry {
  display: string
  timestamp: number
  project: string
  sessionId: string
  taskId?: string   // set for scheduler-triggered sessions; used to deduplicate
}

interface RawMessage {
  type: string
  uuid: string
  parentUuid: string | null
  sessionId: string
  timestamp: string
  message?: {
    role: string
    content: string | Array<{ type: string; text?: string }>
  }
  cwd?: string
}

interface ToolUseBlock {
  type: 'tool_use'
  name: string
  input: {
    file_path?: string
    notebook_path?: string
    [key: string]: unknown
  }
}

// Cache: sessionId → file path
const sessionFileCache = new Map<string, string>()

export class HistoryService {
  async listSessions(): Promise<SessionSummary[]> {
    const entries = await readJsonlFile<HistoryEntry>(PATHS.historyFile)

    // Deduplicate: for entries with a taskId, keep only the latest per taskId.
    // For regular sessions, keep the latest per sessionId.
    // Process in order (oldest→newest) so later entries win.
    const bySessionId = new Map<string, HistoryEntry>()
    const byTaskId = new Map<string, HistoryEntry>()

    for (const entry of entries) {
      if (!entry.sessionId) continue
      if (entry.taskId) {
        // For task entries, track latest by taskId
        const prev = byTaskId.get(entry.taskId)
        if (!prev || entry.timestamp > prev.timestamp) {
          byTaskId.set(entry.taskId, entry)
        }
      } else {
        // Regular session: deduplicate by sessionId
        const prev = bySessionId.get(entry.sessionId)
        if (!prev || entry.timestamp > prev.timestamp) {
          bySessionId.set(entry.sessionId, entry)
        }
      }
    }

    // Merge: task entries are indexed by their sessionId for display
    // (a task session may also appear in bySessionId from old entries; prefer byTaskId)
    const taskSessionIds = new Set(Array.from(byTaskId.values()).map(e => e.sessionId))
    const merged = [
      ...Array.from(byTaskId.values()),
      ...Array.from(bySessionId.values()).filter(e => !taskSessionIds.has(e.sessionId)),
    ]

    return merged
      .sort((a, b) => b.timestamp - a.timestamp)
      .map(e => ({
        sessionId: e.sessionId,
        display: e.display || 'Untitled',
        timestamp: e.timestamp,
        project: e.project || '',
        cwd: e.project || '',
      }))
  }

  async loadSessionMessages(sessionId: string): Promise<Message[]> {
    const filePath = await this.findSessionFile(sessionId)
    if (!filePath) return []

    const raw = await readJsonlFile<RawMessage>(filePath)
    const messages: Message[] = []

    for (const entry of raw) {
      if (entry.type !== 'user' && entry.type !== 'assistant') continue
      if (!entry.message) continue
      if (!['user', 'assistant'].includes(entry.message.role)) continue

      let content = ''
      if (typeof entry.message.content === 'string') {
        content = entry.message.content
      } else if (Array.isArray(entry.message.content)) {
        content = entry.message.content
          .filter(b => b.type === 'text' && b.text)
          .map(b => b.text!)
          .join('')
      }

      if (!content.trim()) continue

      messages.push({
        uuid: entry.uuid || Math.random().toString(36).slice(2),
        parentUuid: entry.parentUuid || null,
        role: entry.message.role as 'user' | 'assistant',
        content,
        timestamp: new Date(entry.timestamp).getTime(),
      })
    }

    return messages
  }

  async loadSessionFiles(sessionId: string): Promise<string[]> {
    const filePath = await this.findSessionFile(sessionId)
    if (!filePath) return []

    const raw = await readJsonlFile<RawMessage>(filePath)
    const files = new Set<string>()

    for (const entry of raw) {
      if (entry.type !== 'assistant') continue
      if (!entry.message) continue
      if (entry.message.role !== 'assistant') continue

      // Extract tool_use blocks from content array
      if (Array.isArray(entry.message.content)) {
        for (const block of entry.message.content) {
          if (block.type !== 'tool_use') continue

          const toolBlock = block as ToolUseBlock
          // Only include Write, Edit, MultiEdit, NotebookEdit tools
          if (!['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(toolBlock.name)) {
            continue
          }

          // Extract file path from input
          const filePath = toolBlock.input?.file_path || toolBlock.input?.notebook_path
          if (filePath && typeof filePath === 'string') {
            files.add(filePath)
          }
        }
      }
    }

    return Array.from(files).sort()
  }

  async findSessionFile(sessionId: string): Promise<string | null> {
    if (sessionFileCache.has(sessionId)) {
      return sessionFileCache.get(sessionId)!
    }

    const projectsDir = PATHS.projectsDir
    if (!fs.existsSync(projectsDir)) return null

    const projectDirs = fs.readdirSync(projectsDir, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => path.join(projectsDir, d.name))

    for (const dir of projectDirs) {
      const candidate = path.join(dir, `${sessionId}.jsonl`)
      if (fs.existsSync(candidate)) {
        sessionFileCache.set(sessionId, candidate)
        return candidate
      }
    }

    return null
  }
}

export const historyService = new HistoryService()
