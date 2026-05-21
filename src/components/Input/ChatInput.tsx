import React, { useState, useRef, useEffect, useCallback } from 'react'
import { useStreamChat } from '../../hooks/useStreamChat'
import { useChatStore } from '../../store/chatStore'
import { useEnabledSkills } from '../../store/skillsStore'
import { useSessionStore } from '../../store/sessionStore'
import { useSettings } from '../../store/settingsStore'
import { ipc } from '../../bridge/ipc'
import type { Skill } from '../../types/skill'
import type { ImageAttachment } from '../../types/ipc'

// ── SlashMenu ──────────────────────────────────────────────────────────────────

interface SlashMenuProps {
  query: string
  onSelect: (skill: Skill) => void
  onClose: () => void
}

function SlashMenu({ query, onSelect, onClose }: SlashMenuProps) {
  const enabledSkills = useEnabledSkills()
  const filtered = enabledSkills.filter(s =>
    s.name.toLowerCase().includes(query.toLowerCase())
  )

  useEffect(() => {
    if (filtered.length === 0) onClose()
  }, [filtered.length, onClose])

  if (filtered.length === 0) return null

  return (
    <div className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-bg-tertiary border border-border-default rounded-lg shadow-xl overflow-hidden z-50">
      <div className="px-3 py-1.5 text-xs text-text-muted border-b border-border-subtle">
        Skills
      </div>
      {filtered.map(skill => (
        <button
          key={skill.name}
          className="w-full px-3 py-2 text-left text-sm text-text-primary hover:bg-bg-hover flex items-center gap-2"
          onMouseDown={e => {
            e.preventDefault()
            onSelect(skill)
          }}
        >
          <span className="text-accent-purple">/</span>
          <span className="font-medium">{skill.name}</span>
        </button>
      ))}
    </div>
  )
}

// ── AtMenu (file picker) ────────────────────────────────────────────────────────

interface DirEntry {
  name: string
  isDirectory: boolean
  path: string
}

interface AtMenuProps {
  query: string          // text after '@'
  basePath: string       // currentCwd to start from
  onSelect: (path: string) => void
  onClose: () => void
}

function AtMenu({ query, basePath, onSelect, onClose }: AtMenuProps) {
  const [browsePath, setBrowsePath] = useState(basePath)
  const [entries, setEntries] = useState<DirEntry[]>([])
  const [activeIdx, setActiveIdx] = useState(0)

  // Reload entries whenever browsePath changes
  useEffect(() => {
    ipc.api.listDirectory(browsePath).then(setEntries).catch(() => setEntries([]))
    setActiveIdx(0)
  }, [browsePath])

  // If query contains a slash, treat the prefix as a sub-path to navigate
  useEffect(() => {
    const slashIdx = query.lastIndexOf('/')
    if (slashIdx >= 0) {
      const dir = query.slice(0, slashIdx)
      const candidate = dir.startsWith('/')
        ? dir
        : basePath + '/' + dir
      setBrowsePath(candidate)
    } else {
      setBrowsePath(basePath)
    }
  }, [query, basePath])

  // Filter by the part after the last slash
  const filterText = query.includes('/') ? query.slice(query.lastIndexOf('/') + 1) : query
  const filtered = entries.filter(e =>
    e.name.toLowerCase().includes(filterText.toLowerCase())
  )

  useEffect(() => { setActiveIdx(0) }, [filterText])

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIdx(i => Math.min(i + 1, filtered.length - 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIdx(i => Math.max(i - 1, 0))
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault()
        e.stopPropagation()
        const entry = filtered[activeIdx]
        if (entry.isDirectory) {
          setBrowsePath(entry.path)
        } else {
          onSelect(entry.path)
        }
      } else if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [filtered, activeIdx, onSelect, onClose])

  const home = (window as any).electronEnv?.HOME || ''
  const shortBase = browsePath.startsWith(home) ? '~' + browsePath.slice(home.length) : browsePath

  if (filtered.length === 0 && filterText === '') return null

  return (
    <div className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-bg-tertiary border border-border-default rounded-lg shadow-xl overflow-hidden z-50 max-h-64 flex flex-col">
      {/* Header: current browse path */}
      <div className="px-3 py-1.5 text-xs text-text-muted border-b border-border-subtle flex items-center gap-1.5 flex-shrink-0">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent-blue">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
        </svg>
        <span className="truncate">{shortBase}</span>
      </div>

      {/* File list */}
      <div className="overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="px-3 py-2 text-xs text-text-muted">No matches</div>
        ) : (
          filtered.map((entry, idx) => (
            <button
              key={entry.path}
              className={`w-full px-3 py-1.5 text-left text-sm flex items-center gap-2 transition-colors
                ${idx === activeIdx ? 'bg-bg-hover text-text-primary' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'}`}
              onMouseDown={e => {
                e.preventDefault()
                if (entry.isDirectory) {
                  setBrowsePath(entry.path)
                } else {
                  onSelect(entry.path)
                }
              }}
              onMouseEnter={() => setActiveIdx(idx)}
            >
              {entry.isDirectory ? (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                     className="text-accent-blue flex-shrink-0">
                  <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                     className="text-text-muted flex-shrink-0">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/>
                </svg>
              )}
              <span className={entry.isDirectory ? 'font-medium' : ''}>{entry.name}</span>
              {entry.isDirectory && (
                <span className="ml-auto text-text-muted text-xs">›</span>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  )
}

// ── ChatInput ──────────────────────────────────────────────────────────────────

export function ChatInput() {
  const [value, setValue] = useState('')
  const [slashQuery, setSlashQuery] = useState<string | null>(null)
  const [atQuery, setAtQuery] = useState<string | null>(null)
  const [pendingImages, setPendingImages] = useState<ImageAttachment[]>([])
  const [isDragOver, setIsDragOver] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const { sendMessage, abort } = useStreamChat()
  const { isStreaming } = useChatStore()
  const { currentCwd } = useSessionStore()
  const { enterToSend } = useSettings()

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = Math.min(ta.scrollHeight, 240) + 'px'
  }, [value])

  const handlePaste = useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData.items)
    // Accept any file item — some macOS screenshots come through with empty type
    const fileItems = items.filter(item => item.kind === 'file')
    if (fileItems.length === 0) return

    const imageBlobs: { blob: File; mimeType: string }[] = []
    for (const item of fileItems) {
      const blob = item.getAsFile()
      if (!blob) continue
      const mimeType = (blob.type || item.type || 'image/png')
      if (!mimeType.startsWith('image/')) continue
      imageBlobs.push({ blob, mimeType })
    }
    if (imageBlobs.length === 0) return

    e.preventDefault()
    const remaining = 5 - pendingImages.length
    if (remaining <= 0) return

    imageBlobs.slice(0, remaining).forEach(({ blob, mimeType }) => {
      const reader = new FileReader()
      reader.onload = () => {
        const dataUrl = reader.result as string
        setPendingImages(prev => prev.length < 5 ? [...prev, { dataUrl, mimeType }] : prev)
      }
      reader.readAsDataURL(blob)
    })
  }, [pendingImages.length])

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    // Only clear if leaving the container entirely (not entering a child)
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false)
    }
  }, [])

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(false)

    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return

    const imageFiles: File[] = []
    const otherFiles: File[] = []
    for (const file of files) {
      if (file.type.startsWith('image/')) {
        imageFiles.push(file)
      } else {
        otherFiles.push(file)
      }
    }

    // Images → base64 preview (same as paste)
    const remaining = 5 - pendingImages.length
    imageFiles.slice(0, remaining).forEach((file) => {
      const reader = new FileReader()
      reader.onload = () => {
        const dataUrl = reader.result as string
        const mimeType = file.type || 'image/png'
        setPendingImages(prev => prev.length < 5 ? [...prev, { dataUrl, mimeType }] : prev)
      }
      reader.readAsDataURL(file)
    })

    // Non-images → insert @path references
    if (otherFiles.length > 0) {
      const refs = otherFiles.map(file => {
        const filePath = (file as any).path || file.name
        const displayPath = currentCwd && filePath.startsWith(currentCwd + '/')
          ? filePath.slice(currentCwd.length + 1)
          : filePath
        return `@${displayPath}`
      })
      const insertion = refs.join(' ') + ' '
      setValue(prev => prev ? prev.trimEnd() + ' ' + insertion : insertion)
    }

    textareaRef.current?.focus()
  }, [pendingImages.length, currentCwd])

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value
    setValue(v)

    // Detect @ mention — find the last @ that isn't preceded by a non-space char
    const atMatch = v.match(/(?:^|\s)@(\S*)$/)
    if (atMatch) {
      setAtQuery(atMatch[1])
      setSlashQuery(null)
      return
    }

    // Detect slash command
    const lastWord = v.split(/\s/).pop() ?? ''
    if (lastWord.startsWith('/')) {
      setSlashQuery(lastWord.slice(1))
      setAtQuery(null)
    } else {
      setSlashQuery(null)
      setAtQuery(null)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Let AtMenu handle arrow keys and Enter when open
    if (atQuery !== null && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      return
    }
    if (atQuery !== null && e.key === 'Enter') {
      // AtMenu will intercept via window listener — prevent textarea newline
      e.preventDefault()
      return
    }
    if (e.key === 'Enter' && atQuery === null) {
      // enterToSend=true: Enter sends, Shift+Enter newline
      // enterToSend=false (default): Shift+Enter sends, Enter newline
      const shouldSend = enterToSend ? !e.shiftKey : e.shiftKey
      if (shouldSend) {
        e.preventDefault()
        handleSend()
      }
    }
    if (e.key === 'Escape') {
      setSlashQuery(null)
      setAtQuery(null)
    }
  }

  const handleSend = useCallback(() => {
    const trimmed = value.trim()
    if ((!trimmed && pendingImages.length === 0) || isStreaming) return
    sendMessage(trimmed, pendingImages.length > 0 ? pendingImages : undefined)
    setValue('')
    setPendingImages([])
    setSlashQuery(null)
    setAtQuery(null)
  }, [value, pendingImages, isStreaming, sendMessage])

  const handleSkillSelect = (skill: Skill) => {
    const words = value.split(/(\s+)/)
    const lastWord = words[words.length - 1]
    if (lastWord.startsWith('/')) {
      words[words.length - 1] = `/${skill.name} `
    }
    setValue(words.join(''))
    setSlashQuery(null)
    textareaRef.current?.focus()
  }

  const handleFileSelect = (filePath: string) => {
    // Use relative path if the file is inside currentCwd, otherwise fall back to absolute
    const displayPath = currentCwd && filePath.startsWith(currentCwd + '/')
      ? filePath.slice(currentCwd.length + 1)
      : filePath
    // Replace the @... token at the end of value with @displayPath
    const replaced = value.replace(/(?:^|(\s))@\S*$/, (_, space) => `${space ?? ''}@${displayPath} `)
    setValue(replaced)
    setAtQuery(null)
    textareaRef.current?.focus()
  }

  return (
    <div className="relative px-4 py-3">
      {slashQuery !== null && (
        <SlashMenu
          query={slashQuery}
          onSelect={handleSkillSelect}
          onClose={() => setSlashQuery(null)}
        />
      )}

      {atQuery !== null && (
        <AtMenu
          query={atQuery}
          basePath={currentCwd}
          onSelect={handleFileSelect}
          onClose={() => setAtQuery(null)}
        />
      )}

      <div
        className={`flex flex-col bg-bg-tertiary border rounded-xl focus-within:border-accent-blue/40 transition-colors ${
          isDragOver ? 'border-accent-blue/60 bg-accent-blue/5' : 'border-border-default'
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {isDragOver && (
          <div className="absolute inset-0 rounded-xl flex items-center justify-center pointer-events-none z-10">
            <div className="flex items-center gap-2 text-accent-blue text-sm font-medium bg-bg-tertiary/90 px-4 py-2 rounded-lg border border-accent-blue/40 shadow">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="17 8 12 3 7 8"/>
                <line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
              拖入文件
            </div>
          </div>
        )}
        {/* Image preview strip */}
        {pendingImages.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-2">
            {pendingImages.map((img, i) => (
              <div key={i} className="relative group flex-shrink-0">
                <img
                  src={img.dataUrl}
                  alt={`attachment ${i + 1}`}
                  className="w-12 h-12 rounded-lg object-cover border border-border-subtle"
                />
                <button
                  onMouseDown={e => {
                    e.preventDefault()
                    setPendingImages(prev => prev.filter((_, idx) => idx !== i))
                  }}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-bg-primary border border-border-default text-text-muted hover:text-text-primary flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Remove"
                >
                  <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 px-3 py-2">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={enterToSend
              ? 'Message Claude… (@ for files, / for skills, Shift+Enter for newline)'
              : 'Message Claude… (@ for files, / for skills, Shift+Enter to send)'
            }
            rows={1}
            className="
              flex-1 resize-none bg-transparent outline-none
              text-text-primary placeholder:text-text-muted
              text-sm leading-relaxed min-h-[24px] max-h-[240px]
              overflow-y-auto
            "
            style={{ height: '24px' }}
          />

          {isStreaming ? (
            <button
              onClick={abort}
              className="p-1.5 rounded-lg bg-accent-red/20 hover:bg-accent-red/30 text-accent-red transition-colors flex-shrink-0"
              title="Stop"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <rect x="4" y="4" width="16" height="16" rx="2" />
              </svg>
            </button>
          ) : (
            <button
              onClick={handleSend}
              disabled={!value.trim() && pendingImages.length === 0}
              className="p-1.5 rounded-lg bg-accent-blue/20 hover:bg-accent-blue/30 text-accent-blue transition-colors flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
              title={enterToSend ? 'Send (Enter)' : 'Send (Shift+Enter)'}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
