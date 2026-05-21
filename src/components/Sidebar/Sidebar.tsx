import React, { useState, useMemo, useRef, useEffect } from 'react'
import * as ContextMenu from '@radix-ui/react-context-menu'
import * as Tooltip from '@radix-ui/react-tooltip'
import { useSessionStore } from '../../store/sessionStore'
import { useSessionHistory } from '../../hooks/useSessionHistory'
import { useChatStore } from '../../store/chatStore'
import { ipc } from '../../bridge/ipc'
import type { SessionSummary } from '../../types/ipc'

function joinPath(...parts: string[]): string {
  return parts.join('/').replace(/\/+/g, '/').replace(/\/$/, '') || '/'
}

const HOME = (window as any).electronEnv?.HOME || ''

function shortenPath(p: string): string {
  const display = p.startsWith(HOME) ? '~' + p.slice(HOME.length) : p
  const parts = display.split('/')
  return parts.length > 3 ? '…/' + parts.slice(-2).join('/') : display
}

function formatTimestamp(ts: number) {
  const d = new Date(ts)
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (ts >= todayStart) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

// ── Tree building ─────────────────────────────────────────────────────────────

interface FolderNode {
  path: string
  label: string
  sessions: SessionSummary[]
  children: FolderNode[]
  latestTimestamp: number
}

function buildFolderTree(sessions: SessionSummary[]): FolderNode[] {
  const cwdMap = new Map<string, SessionSummary[]>()
  for (const s of sessions) {
    const cwd = (s.cwd || s.project || '').replace(/\/$/, '')
    if (!cwd) continue
    if (!cwdMap.has(cwd)) cwdMap.set(cwd, [])
    cwdMap.get(cwd)!.push(s)
  }

  const cwds = Array.from(cwdMap.keys()).sort()
  if (cwds.length === 0) return []

  const findParent = (p: string): string | null => {
    let best: string | null = null
    for (const other of cwds) {
      if (other !== p && p.startsWith(other + '/')) {
        if (best === null || other.length > best.length) best = other
      }
    }
    return best
  }

  const nodeMap = new Map<string, FolderNode>()
  for (const cwd of cwds) {
    const s = cwdMap.get(cwd)!.sort((a, b) => b.timestamp - a.timestamp)
    nodeMap.set(cwd, {
      path: cwd,
      label: cwd.split('/').pop() || cwd,
      sessions: s,
      children: [],
      latestTimestamp: Math.max(...s.map(x => x.timestamp)),
    })
  }

  const roots: FolderNode[] = []
  for (const cwd of cwds) {
    const parent = findParent(cwd)
    if (parent && nodeMap.has(parent)) {
      nodeMap.get(parent)!.children.push(nodeMap.get(cwd)!)
    } else {
      const node = nodeMap.get(cwd)!
      node.label = shortenPath(cwd)
      roots.push(node)
    }
  }

  const propagate = (node: FolderNode) => {
    for (const child of node.children) {
      propagate(child)
      node.latestTimestamp = Math.max(node.latestTimestamp, child.latestTimestamp)
    }
    node.children.sort((a, b) => b.latestTimestamp - a.latestTimestamp)
  }
  roots.forEach(propagate)
  roots.sort((a, b) => b.latestTimestamp - a.latestTimestamp)

  return roots
}

// ── InlineFolderInput ─────────────────────────────────────────────────────────
// A tiny inline text input for naming a new folder

interface InlineFolderInputProps {
  parentPath: string
  onConfirm: (newPath: string) => void
  onCancel: () => void
  depth: number
}

function InlineFolderInput({ parentPath, onConfirm, onCancel, depth }: InlineFolderInputProps) {
  const [name, setName] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  const commit = async () => {
    const trimmed = name.trim().replace(/[/\\]/g, '-')
    if (!trimmed) { onCancel(); return }
    const newPath = joinPath(parentPath, trimmed)
    const result = await ipc.api.createDirectory(newPath)
    if (result.ok) {
      onConfirm(newPath)
    } else {
      // show error inline briefly then cancel
      alert(`无法创建文件夹：${result.error}`)
      onCancel()
    }
  }

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') commit()
    else if (e.key === 'Escape') onCancel()
  }

  const indent = depth > 0 ? 'ml-3 pl-1' : ''

  return (
    <div className={`flex items-center gap-1.5 px-2 py-1 ${indent}`}>
      {/* Folder icon */}
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
           className="text-accent-blue flex-shrink-0 ml-4">
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
      </svg>
      <input
        ref={inputRef}
        value={name}
        onChange={e => setName(e.target.value)}
        onKeyDown={handleKey}
        onBlur={onCancel}
        placeholder="文件夹名称"
        className="flex-1 min-w-0 bg-bg-tertiary border border-accent-blue/50 rounded px-1.5 py-0.5
                   text-xs text-text-primary outline-none focus:border-accent-blue"
      />
      <button
        onMouseDown={e => { e.preventDefault(); commit() }}
        className="text-accent-blue hover:text-accent-blue/80 flex-shrink-0"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </button>
    </div>
  )
}

// ── SessionItem ────────────────────────────────────────────────────────────────

interface SessionItemProps {
  session: SessionSummary
  isActive: boolean
}

function SessionItem({ session, isActive }: SessionItemProps) {
  const { selectSession } = useSessionStore()
  const { setMessages, clear, setTouchedFiles } = useChatStore()

  const handleSelect = async (mode: 'resume' | 'fork') => {
    if (mode === 'resume') {
      selectSession(session.sessionId, 'resume', undefined, session.cwd)
      const messages = await ipc.api.loadSessionMessages(session.sessionId)
      const files = await ipc.api.loadSessionFiles(session.sessionId)
      setMessages(messages)
      setTouchedFiles(files)
    } else {
      selectSession(session.sessionId, 'fork', session.sessionId, session.cwd)
      clear()
    }
  }

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <div
          className={`
            px-3 py-2 rounded-md cursor-pointer select-none
            transition-colors duration-100
            ${isActive
              ? 'bg-bg-active text-text-primary'
              : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
            }
          `}
          onClick={() => handleSelect('resume')}
        >
          <div className="text-xs font-medium truncate leading-5">
            {session.display || 'Untitled'}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-xs text-text-muted">{formatTimestamp(session.timestamp)}</span>
          </div>
        </div>
      </ContextMenu.Trigger>

      <ContextMenu.Portal>
        <ContextMenu.Content className="z-50 min-w-[160px] bg-bg-tertiary border border-border-default rounded-lg shadow-xl py-1 text-sm text-text-primary">
          <ContextMenu.Item
            className="px-3 py-1.5 cursor-pointer hover:bg-bg-hover outline-none"
            onSelect={() => handleSelect('resume')}
          >Resume</ContextMenu.Item>
          <ContextMenu.Item
            className="px-3 py-1.5 cursor-pointer hover:bg-bg-hover outline-none"
            onSelect={() => handleSelect('fork')}
          >Fork (New from here)</ContextMenu.Item>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}

// ── FolderTreeNode ─────────────────────────────────────────────────────────────

interface FolderTreeNodeProps {
  node: FolderNode
  depth: number
  activeSessionId: string | null
}

function FolderTreeNode({ node, depth, activeSessionId }: FolderTreeNodeProps) {
  const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000
  const hasRecent = node.latestTimestamp > Date.now() - ONE_WEEK_MS
  const [open, setOpen] = useState(depth === 0 || hasRecent)
  const [creatingChild, setCreatingChild] = useState(false)
  const { startNewChat, setCwd } = useSessionStore()
  const { clear } = useChatStore()

  const totalCount = node.sessions.length + node.children.reduce((acc, c) => acc + c.sessions.length, 0)

  const handleNewInFolder = () => {
    setCwd(node.path)
    startNewChat()
    clear()
  }

  const handleNewSubfolder = () => {
    setOpen(true)
    setCreatingChild(true)
  }

  const handleSubfolderCreated = (newPath: string) => {
    setCreatingChild(false)
    // Navigate into the new folder and start a new chat
    setCwd(newPath)
    startNewChat()
    clear()
  }

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <div className={depth > 0 ? 'border-l border-border-subtle ml-3 pl-1' : ''}>
          {/* Folder header row */}
          <Tooltip.Provider delayDuration={500}>
            <Tooltip.Root>
              <Tooltip.Trigger asChild>
                <div
                  className="group flex items-center gap-1.5 px-2 py-1.5 rounded-md
                             hover:bg-bg-hover cursor-pointer transition-colors"
                  onClick={() => {
                    setOpen(o => !o)
                    setCwd(node.path)
                  }}
                >
                  {/* Chevron */}
                  <svg
                    width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                    className={`text-text-muted flex-shrink-0 transition-transform duration-150 ${open ? '' : '-rotate-90'}`}
                  >
                    <polyline points="6 9 12 15 18 9"/>
                  </svg>

                  {/* Folder icon */}
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                       className={`flex-shrink-0 ${depth === 0 ? 'text-accent-blue' : 'text-text-muted'}`}>
                    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                  </svg>

                  <span className={`text-xs truncate flex-1 ${depth === 0 ? 'font-semibold text-text-secondary' : 'font-medium text-text-muted'}`}>
                    {node.label}
                  </span>

                  {/* New chat button — only visible on hover */}
                  <button
                    onClick={e => { e.stopPropagation(); handleNewInFolder() }}
                    title="在此目录新建对话"
                    className="opacity-0 group-hover:opacity-100 flex-shrink-0 p-0.5 rounded
                               text-text-muted hover:text-accent-blue hover:bg-accent-blue/10
                               transition-all duration-100"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                         strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                    </svg>
                  </button>

                  <span className="text-xs text-text-muted opacity-50 flex-shrink-0 group-hover:hidden">{totalCount}</span>
                </div>
              </Tooltip.Trigger>

              <Tooltip.Portal>
                <Tooltip.Content
                  side="right"
                  sideOffset={8}
                  className="z-50 px-2.5 py-1.5 rounded-md text-xs bg-bg-tertiary border border-border-default text-text-primary shadow-xl max-w-xs break-all"
                >
                  {node.path}
                  <Tooltip.Arrow className="fill-bg-tertiary" />
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          </Tooltip.Provider>

          {/* Expanded content */}
          {open && (
            <div>
              {/* Inline new subfolder input */}
              {creatingChild && (
                <InlineFolderInput
                  parentPath={node.path}
                  depth={depth + 1}
                  onConfirm={handleSubfolderCreated}
                  onCancel={() => setCreatingChild(false)}
                />
              )}

              {/* Direct sessions */}
              {node.sessions.map(s => (
                <SessionItem key={s.sessionId} session={s} isActive={s.sessionId === activeSessionId} />
              ))}

              {/* Child folders */}
              {node.children.map(child => (
                <FolderTreeNode key={child.path} node={child} depth={depth + 1} activeSessionId={activeSessionId} />
              ))}
            </div>
          )}
        </div>
      </ContextMenu.Trigger>

      {/* Right-click context menu */}
      <ContextMenu.Portal>
        <ContextMenu.Content className="z-50 min-w-[180px] bg-bg-tertiary border border-border-default rounded-lg shadow-xl py-1 text-sm text-text-primary">
          <ContextMenu.Item
            className="px-3 py-1.5 cursor-pointer hover:bg-bg-hover outline-none flex items-center gap-2"
            onSelect={handleNewInFolder}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            在此目录新建对话
          </ContextMenu.Item>
          <ContextMenu.Item
            className="px-3 py-1.5 cursor-pointer hover:bg-bg-hover outline-none flex items-center gap-2"
            onSelect={handleNewSubfolder}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
              <line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/>
            </svg>
            新建子文件夹
          </ContextMenu.Item>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}

// ── CwdBar ─────────────────────────────────────────────────────────────────────

function CwdBar() {
  const { currentCwd, setCwd, startNewChat } = useSessionStore()
  const { clear } = useChatStore()
  const [creating, setCreating] = useState(false)
  const display = currentCwd.startsWith(HOME) ? '~' + currentCwd.slice(HOME.length) : currentCwd
  const parts = display.split('/')
  const short = parts.length > 3 ? '…/' + parts.slice(-2).join('/') : display

  const handleClick = async () => {
    const chosen = await ipc.api.openFolderDialog()
    if (chosen) setCwd(chosen)
  }

  const handleNewFolder = (e: React.MouseEvent) => {
    e.stopPropagation()
    setCreating(true)
  }

  const handleFolderCreated = (newPath: string) => {
    setCreating(false)
    setCwd(newPath)
    startNewChat()
    clear()
  }

  return (
    <div className="mx-3 mb-2">
      <Tooltip.Provider delayDuration={500}>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <div
              onClick={handleClick}
              className="px-2 py-1.5 rounded-md flex items-center gap-1.5
                         bg-bg-tertiary hover:bg-bg-hover cursor-pointer transition-colors group"
            >
              {/* Folder icon */}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                   className="text-accent-blue flex-shrink-0">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
              </svg>
              <span className="text-xs text-text-secondary truncate flex-1">{short}</span>

              {/* New subfolder button */}
              <button
                onClick={handleNewFolder}
                title="在当前目录新建文件夹"
                className="opacity-0 group-hover:opacity-100 flex-shrink-0 p-0.5 rounded
                           text-text-muted hover:text-accent-blue hover:bg-accent-blue/10
                           transition-all duration-100"
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                  <line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/>
                </svg>
              </button>

              {/* Chevron */}
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                   className="text-text-muted flex-shrink-0 opacity-0 group-hover:opacity-100">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </div>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content
              side="right"
              sideOffset={8}
              className="z-50 px-2.5 py-1.5 rounded-md text-xs bg-bg-tertiary border border-border-default text-text-primary shadow-xl max-w-xs break-all"
            >
              {currentCwd}
              <Tooltip.Arrow className="fill-bg-tertiary" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>

      {/* Inline new-folder input below the bar */}
      {creating && (
        <div className="mt-1">
          <InlineFolderInput
            parentPath={currentCwd}
            depth={0}
            onConfirm={handleFolderCreated}
            onCancel={() => setCreating(false)}
          />
        </div>
      )}
    </div>
  )
}

// ── Sidebar ────────────────────────────────────────────────────────────────────

export function Sidebar() {
  const { searchQuery, setSearchQuery, startNewChat, activeSessionId } = useSessionStore()
  const { sessions, isLoading } = useSessionHistory()
  const { clear } = useChatStore()

  const folderTree = useMemo(() => buildFolderTree(sessions), [sessions])

  const handleNewChat = () => {
    startNewChat()
    clear()
  }

  return (
    <aside className="flex flex-col h-full bg-bg-secondary border-r border-border-default">
      {/* New Chat button */}
      <div className="p-3 pb-2">
        <button
          onClick={handleNewChat}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-md
            bg-accent-blue/10 hover:bg-accent-blue/20 text-accent-blue
            text-sm font-medium transition-colors"
        >
          <span className="text-base leading-none">+</span>
          New Chat
        </button>
      </div>

      {/* Current working directory bar */}
      <CwdBar />

      {/* Search */}
      <div className="px-3 pb-2">
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search sessions..."
          className="
            w-full px-3 py-1.5 rounded-md text-xs
            bg-bg-tertiary border border-border-default
            text-text-primary placeholder:text-text-muted
            outline-none focus:border-accent-blue/50
            transition-colors
          "
        />
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {isLoading ? (
          <div className="px-3 py-4 text-xs text-text-muted">Loading...</div>
        ) : searchQuery.trim() ? (
          sessions.length === 0
            ? <div className="px-3 py-4 text-xs text-text-muted">No sessions found</div>
            : sessions.map(s => (
                <SessionItem key={s.sessionId} session={s} isActive={s.sessionId === activeSessionId} />
              ))
        ) : (
          folderTree.length === 0
            ? <div className="px-3 py-4 text-xs text-text-muted">No sessions found</div>
            : folderTree.map(node => (
                <FolderTreeNode key={node.path} node={node} depth={0} activeSessionId={activeSessionId} />
              ))
        )}
      </div>
    </aside>
  )
}
