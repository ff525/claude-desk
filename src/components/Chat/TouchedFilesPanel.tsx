import React, { useState, useEffect } from 'react'
import { ipc } from '../../bridge/ipc'
import { useSessionStore } from '../../store/sessionStore'

interface DirEntry {
  name: string
  isDirectory: boolean
  path: string
}

const FolderIcon = ({ className }: { className?: string }) => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>
)

const FileIcon = ({ className }: { className?: string }) => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
  </svg>
)

// ── Recursive tree node ────────────────────────────────────────────────────────

interface TreeNodeProps {
  entry: DirEntry
  depth: number
}

function TreeNode({ entry, depth }: TreeNodeProps) {
  const [open, setOpen] = useState(false)
  const [children, setChildren] = useState<DirEntry[]>([])
  const [loaded, setLoaded] = useState(false)

  const toggle = async () => {
    if (!entry.isDirectory) return
    if (!loaded) {
      const result = await ipc.api.listDirectory(entry.path).catch(() => [] as DirEntry[])
      setChildren(result)
      setLoaded(true)
    }
    setOpen(o => !o)
  }

  const indent = depth * 12

  return (
    <div>
      <div
        title={entry.path}
        onClick={entry.isDirectory ? toggle : undefined}
        className={`flex items-center gap-1.5 py-0.5 px-2 rounded text-xs transition-colors
          ${entry.isDirectory
            ? 'cursor-pointer hover:bg-bg-hover text-text-secondary'
            : 'cursor-default text-text-muted'}`}
        style={{ paddingLeft: `${8 + indent}px` }}
      >
        {/* Chevron for folders */}
        {entry.isDirectory ? (
          <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
               className={`flex-shrink-0 text-text-muted transition-transform duration-100 ${open ? '' : '-rotate-90'}`}>
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        ) : (
          <span className="w-[9px] flex-shrink-0" />
        )}

        {entry.isDirectory
          ? <FolderIcon className="text-accent-blue flex-shrink-0" />
          : <FileIcon className="text-text-muted flex-shrink-0" />
        }

        <span className={`truncate ${entry.isDirectory ? 'font-medium' : ''}`}>
          {entry.name}
        </span>
      </div>

      {open && children.length > 0 && (
        <div>
          {children.map(child => (
            <TreeNode key={child.path} entry={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  )
}

// ── CurrentDirPanel ────────────────────────────────────────────────────────────

export function CurrentDirPanel() {
  const { currentCwd } = useSessionStore()
  const [isOpen, setIsOpen] = useState(false)
  const [entries, setEntries] = useState<DirEntry[]>([])

  // Reload root entries when cwd changes (if panel is open)
  useEffect(() => {
    if (!currentCwd) return
    setEntries([])   // clear stale entries immediately
    if (!isOpen) return
    ipc.api.listDirectory(currentCwd).then(setEntries).catch(() => setEntries([]))
  }, [currentCwd, isOpen])

  const home = (window as any).electronEnv?.HOME || ''
  const shortCwd = currentCwd
    ? currentCwd.startsWith(home) ? '~' + currentCwd.slice(home.length) : currentCwd
    : ''

  return (
    <div className="border-b border-border-subtle bg-bg-secondary">
      {/* Header row */}
      <div
        onClick={() => setIsOpen(o => !o)}
        className="flex items-center gap-2 px-4 py-2.5 cursor-pointer hover:bg-bg-tertiary transition-colors"
      >
        <svg
          width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          className={`text-text-muted flex-shrink-0 transition-transform duration-150 ${isOpen ? '' : '-rotate-90'}`}
        >
          <polyline points="6 9 12 15 18 9"/>
        </svg>

        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
             className="text-accent-blue flex-shrink-0">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
        </svg>

        <span className="text-xs font-medium text-text-secondary truncate flex-1">
          {shortCwd || 'Current Directory'}
        </span>
      </div>

      {/* Tree content */}
      {isOpen && (
        <div className="bg-bg-tertiary border-t border-border-subtle max-h-64 overflow-y-auto py-1">
          {entries.length === 0 ? (
            <div className="text-xs text-text-muted px-4 py-2">Empty directory</div>
          ) : (
            entries.map(entry => (
              <TreeNode key={entry.path} entry={entry} depth={0} />
            ))
          )}
        </div>
      )}
    </div>
  )
}
