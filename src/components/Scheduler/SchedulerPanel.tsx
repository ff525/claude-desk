import React, { useEffect, useState } from 'react'
import * as Switch from '@radix-ui/react-switch'
import * as Dialog from '@radix-ui/react-dialog'
import { useSchedulerStore, describeSchedule } from '../../store/schedulerStore'
import { useSessionStore } from '../../store/sessionStore'
import { useChatStore } from '../../store/chatStore'
import { ipc } from '../../bridge/ipc'
import type { ScheduledTask, ScheduleFrequency, TimeSlot } from '../../types/scheduler'

// ── TaskEditor ─────────────────────────────────────────────────────────────────

interface TaskEditorProps {
  task: ScheduledTask | null
  onClose: () => void
}

function getInitialTimes(task: ScheduledTask | null): TimeSlot[] {
  if (!task) return [{ hour: 9, minute: 0 }]
  const s = task.schedule as any
  if (s.type === 'daily' || s.type === 'weekly') {
    // Handle both new format (times array) and old format (hour/minute fields)
    if (Array.isArray(s.times) && s.times.length > 0) return s.times
    if (typeof s.hour === 'number') return [{ hour: s.hour, minute: s.minute ?? 0 }]
  }
  return [{ hour: 9, minute: 0 }]
}

function TimeSlotRow({
  slot,
  onChange,
  onRemove,
  canRemove,
}: {
  slot: TimeSlot
  onChange: (s: TimeSlot) => void
  onRemove: () => void
  canRemove: boolean
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="text"
        inputMode="numeric"
        value={String(slot.hour).padStart(2, '0')}
        onChange={e => {
          const v = Math.min(23, Math.max(0, parseInt(e.target.value.replace(/\D/g, '')) || 0))
          onChange({ ...slot, hour: v })
        }}
        className="w-12 px-2 py-1 text-xs rounded bg-bg-secondary border border-border-default text-text-primary outline-none focus:border-accent-blue/50 text-center"
      />
      <span className="text-xs text-text-muted">:</span>
      <input
        type="text"
        inputMode="numeric"
        value={String(slot.minute).padStart(2, '0')}
        onChange={e => {
          const v = Math.min(59, Math.max(0, parseInt(e.target.value.replace(/\D/g, '')) || 0))
          onChange({ ...slot, minute: v })
        }}
        className="w-12 px-2 py-1 text-xs rounded bg-bg-secondary border border-border-default text-text-primary outline-none focus:border-accent-blue/50 text-center"
      />
      {canRemove && (
        <button
          onClick={onRemove}
          className="text-text-muted hover:text-accent-red transition-colors p-0.5"
          title="Remove this time"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      )}
    </div>
  )
}

function TaskEditor({ task, onClose }: TaskEditorProps) {
  const { saveTask } = useSchedulerStore()
  const { currentCwd } = useSessionStore()

  const [name, setName] = useState(task?.name ?? '')
  const [prompt, setPrompt] = useState(task?.prompt ?? '')
  const [cwd, setCwd] = useState(task?.cwd ?? currentCwd)
  const [freqType, setFreqType] = useState<'daily' | 'weekly' | 'interval'>(
    (task?.schedule.type ?? 'daily') as 'daily' | 'weekly' | 'interval'
  )
  const [times, setTimes] = useState<TimeSlot[]>(getInitialTimes(task))
  const [dayOfWeek, setDayOfWeek] = useState(
    task?.schedule.type === 'weekly' ? task.schedule.dayOfWeek : 1
  )
  const [intervalStr, setIntervalStr] = useState(
    String(task?.schedule.type === 'interval' ? task.schedule.minutes : 30)
  )
  const [saving, setSaving] = useState(false)

  const buildSchedule = (): ScheduleFrequency => {
    const intervalMins = Math.max(1, parseInt(intervalStr) || 1)
    if (freqType === 'daily') return { type: 'daily', times }
    if (freqType === 'weekly') return { type: 'weekly', dayOfWeek, times }
    return { type: 'interval', minutes: intervalMins }
  }

  const addTime = () => {
    // Add a slot after the last one (+ 1 hour, clamped)
    const last = times[times.length - 1]
    const newHour = Math.min(23, last.hour + 1)
    setTimes([...times, { hour: newHour, minute: last.minute }])
  }

  const updateTime = (i: number, slot: TimeSlot) => {
    setTimes(times.map((t, idx) => idx === i ? slot : t))
  }

  const removeTime = (i: number) => {
    setTimes(times.filter((_, idx) => idx !== i))
  }

  const handleSave = async () => {
    if (!name.trim() || !prompt.trim()) return
    setSaving(true)
    await saveTask({
      id: task?.id,
      name: name.trim(),
      prompt: prompt.trim(),
      cwd,
      enabled: task?.enabled ?? true,
      schedule: buildSchedule(),
      lastRunAt: task?.lastRunAt,
    } as any)
    setSaving(false)
    onClose()
  }

  const handlePickCwd = async () => {
    const chosen = await ipc.api.openFolderDialog()
    if (chosen) setCwd(chosen)
  }

  const home = (window as any).electronEnv?.HOME || ''
  const shortCwd = cwd.startsWith(home) ? '~' + cwd.slice(home.length) : cwd

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  return (
    <div className="flex flex-col gap-3">
      {/* Name */}
      <div>
        <label className="text-xs text-text-muted mb-1 block">Task name</label>
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="e.g. Daily standup summary"
          className="w-full px-3 py-2 rounded-lg bg-bg-secondary border border-border-default text-text-primary text-sm outline-none focus:border-accent-blue/50"
        />
      </div>

      {/* Prompt */}
      <div>
        <label className="text-xs text-text-muted mb-1 block">Prompt</label>
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          placeholder="What should Claude do?"
          rows={3}
          className="w-full px-3 py-2 rounded-lg bg-bg-secondary border border-border-default text-text-primary text-sm outline-none focus:border-accent-blue/50 resize-none"
        />
      </div>

      {/* Working directory */}
      <div>
        <label className="text-xs text-text-muted mb-1 block">Working directory</label>
        <div
          onClick={handlePickCwd}
          title={cwd}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-bg-secondary border border-border-default cursor-pointer hover:border-accent-blue/50 transition-colors"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
               className="text-accent-blue flex-shrink-0">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
          </svg>
          <span className="text-sm text-text-primary truncate flex-1">{shortCwd || 'Click to select…'}</span>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
               className="text-text-muted flex-shrink-0">
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </div>
      </div>

      {/* Schedule */}
      <div>
        <label className="text-xs text-text-muted mb-1 block">Schedule</label>
        <div className="flex gap-2 flex-wrap">
          {(['daily', 'weekly', 'interval'] as const).map(t => (
            <button
              key={t}
              onClick={() => setFreqType(t)}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                freqType === t
                  ? 'bg-accent-blue/20 text-accent-blue'
                  : 'bg-bg-secondary text-text-secondary hover:bg-bg-hover'
              }`}
            >
              {t === 'daily' ? 'Every day' : t === 'weekly' ? 'Every week' : 'Interval'}
            </button>
          ))}
        </div>

        <div className="mt-2">
          {freqType === 'interval' ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-muted">Every</span>
              <input
                type="text"
                inputMode="numeric"
                value={intervalStr}
                onChange={e => setIntervalStr(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="30"
                className="w-16 px-2 py-1 text-xs rounded bg-bg-secondary border border-border-default text-text-primary outline-none focus:border-accent-blue/50"
              />
              <span className="text-xs text-text-muted">minutes</span>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {freqType === 'weekly' && (
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs text-text-muted w-6">On</span>
                  <select
                    value={dayOfWeek}
                    onChange={e => setDayOfWeek(Number(e.target.value))}
                    className="px-2 py-1 text-xs rounded bg-bg-secondary border border-border-default text-text-primary outline-none focus:border-accent-blue/50"
                  >
                    {days.map((d, i) => (
                      <option key={i} value={i}>{d}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Time slots */}
              {times.map((slot, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-xs text-text-muted w-6">at</span>
                  <TimeSlotRow
                    slot={slot}
                    onChange={s => updateTime(i, s)}
                    onRemove={() => removeTime(i)}
                    canRemove={times.length > 1}
                  />
                </div>
              ))}

              {/* Add time button */}
              <button
                onClick={addTime}
                className="mt-0.5 flex items-center gap-1.5 text-xs text-accent-blue hover:text-accent-blue/80 transition-colors w-fit"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                Add another time
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2 justify-end mt-1">
        <button
          onClick={onClose}
          className="px-3 py-1.5 text-sm text-text-secondary hover:text-text-primary transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !name.trim() || !prompt.trim()}
          className="px-4 py-1.5 text-sm bg-accent-blue/20 hover:bg-accent-blue/30 text-accent-blue rounded-lg transition-colors disabled:opacity-40"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  )
}

// ── TaskItem ───────────────────────────────────────────────────────────────────

interface TaskItemProps {
  task: ScheduledTask
}

function TaskItem({ task }: TaskItemProps) {
  const { toggleTask, deleteTask, runTaskNow } = useSchedulerStore()
  const { selectSession } = useSessionStore()
  const { setMessages, setTouchedFiles } = useChatStore()
  const [editOpen, setEditOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [running, setRunning] = useState(false)

  const handleRunNow = async (e: React.MouseEvent) => {
    e.stopPropagation()
    setRunning(true)
    await runTaskNow(task.id)
    setTimeout(() => setRunning(false), 2000)
  }

  const home = (window as any).electronEnv?.HOME || ''
  const shortCwd = task.cwd.startsWith(home) ? '~' + task.cwd.slice(home.length) : task.cwd
  const parts = shortCwd.split('/')
  const displayCwd = parts.length > 3 ? '…/' + parts.slice(-2).join('/') : shortCwd

  const handleViewSession = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!task.sessionId) return
    selectSession(task.sessionId, 'resume', undefined, task.cwd)
    const messages = await ipc.api.loadSessionMessages(task.sessionId)
    const files = await ipc.api.loadSessionFiles(task.sessionId)
    setMessages(messages)
    setTouchedFiles(files)
  }

  return (
    <>
      <div
        className={`px-3 py-2.5 rounded-lg transition-colors cursor-pointer group ${
          expanded ? 'bg-bg-active' : 'hover:bg-bg-hover'
        }`}
        onClick={() => setExpanded(e => !e)}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-text-primary font-medium truncate flex-1">
            {task.name}
          </span>
          <Switch.Root
            checked={task.enabled}
            onCheckedChange={v => toggleTask(task.id, v)}
            onClick={e => e.stopPropagation()}
            className="w-8 h-4 rounded-full bg-bg-tertiary data-[state=checked]:bg-accent-blue transition-colors outline-none cursor-pointer flex-shrink-0"
          >
            <Switch.Thumb className="block w-3 h-3 rounded-full bg-white shadow translate-x-0.5 data-[state=checked]:translate-x-4 transition-transform" />
          </Switch.Root>
        </div>

        <div className="text-xs text-text-muted mt-0.5 truncate">
          {describeSchedule(task.schedule)}
        </div>

        {expanded && (
          <div className="mt-2 space-y-1">
            <div className="text-xs text-text-muted truncate" title={task.cwd}>
              📁 {displayCwd}
            </div>
            <div className="text-xs text-text-secondary line-clamp-2">
              {task.prompt}
            </div>
            {task.lastRunAt && (
              <div className="text-xs text-text-muted">
                Last run: {new Date(task.lastRunAt).toLocaleString()}
              </div>
            )}
            <div className="flex gap-1 mt-1.5">
              {/* Run now */}
              <button
                className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${running ? 'text-text-muted cursor-default bg-transparent' : 'text-accent-green hover:bg-bg-hover'}`}
                onClick={handleRunNow}
                disabled={running}
                title={running ? '运行中…' : '立即运行'}
              >
                {running ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="animate-spin">
                    <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                    <polygon points="5,3 19,12 5,21"/>
                  </svg>
                )}
              </button>

              {/* View session */}
              {task.sessionId && (
                <button
                  className="w-7 h-7 rounded-md flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-bg-hover transition-colors"
                  onClick={handleViewSession}
                  title="查看对话"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                  </svg>
                </button>
              )}

              {/* Edit */}
              <button
                className="w-7 h-7 rounded-md flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-bg-hover transition-colors"
                onClick={e => { e.stopPropagation(); setEditOpen(true) }}
                title="编辑"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
              </button>

              {/* Delete */}
              <button
                className="w-7 h-7 rounded-md flex items-center justify-center text-text-secondary hover:text-accent-red hover:bg-bg-hover transition-colors"
                onClick={e => { e.stopPropagation(); deleteTask(task.id) }}
                title="删除"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                  <path d="M10 11v6M14 11v6"/>
                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                </svg>
              </button>
            </div>
          </div>
        )}
      </div>

      <Dialog.Root open={editOpen} onOpenChange={setEditOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-40" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[520px] max-h-[85vh] bg-bg-secondary border border-border-default rounded-xl shadow-2xl p-5 flex flex-col gap-4 overflow-y-auto">
            <Dialog.Title className="text-base font-semibold text-text-primary">
              Edit Task: {task.name}
            </Dialog.Title>
            <TaskEditor task={task} onClose={() => setEditOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}

// ── SchedulerPanel ─────────────────────────────────────────────────────────────

export function SchedulerPanel() {
  const { tasks, isLoading, loadError, loadTasks } = useSchedulerStore()
  const [newOpen, setNewOpen] = useState(false)

  useEffect(() => {
    loadTasks()
  }, [loadTasks])

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-3 py-3 border-b border-border-subtle flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-primary">Scheduled Tasks</h3>
        <button
          onClick={() => setNewOpen(true)}
          className="w-6 h-6 rounded-md bg-bg-tertiary hover:bg-bg-hover text-text-secondary hover:text-text-primary flex items-center justify-center text-base transition-colors"
          title="New Task"
        >
          +
        </button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-2">
        {isLoading ? (
          <div className="px-3 py-4 text-xs text-text-muted">Loading…</div>
        ) : loadError ? (
          <div className="px-3 py-4 text-xs text-red-400">{loadError}</div>
        ) : tasks.length === 0 ? (
          <div className="px-3 py-4 text-xs text-text-muted">
            No scheduled tasks. Click + to create one.
          </div>
        ) : (
          tasks.map(task => <TaskItem key={task.id} task={task} />)
        )}
      </div>

      {/* Footer hint */}
      <div className="px-3 py-2 border-t border-border-subtle">
        <p className="text-xs text-text-muted">
          Tasks run automatically and create new chats
        </p>
      </div>

      {/* New task dialog */}
      <Dialog.Root open={newOpen} onOpenChange={setNewOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-40" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[520px] max-h-[85vh] bg-bg-secondary border border-border-default rounded-xl shadow-2xl p-5 flex flex-col gap-4 overflow-y-auto">
            <Dialog.Title className="text-base font-semibold text-text-primary">
              New Scheduled Task
            </Dialog.Title>
            <TaskEditor task={null} onClose={() => setNewOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
