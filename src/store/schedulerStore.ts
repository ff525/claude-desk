import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { ipc } from '../bridge/ipc'
import type { ScheduledTask, ScheduleFrequency, TimeSlot } from '../types/scheduler'

interface SchedulerState {
  tasks: ScheduledTask[]
  isLoading: boolean
  loadError: string | null

  loadTasks: () => Promise<void>
  saveTask: (task: Omit<ScheduledTask, 'id' | 'createdAt'> & { id?: string }) => Promise<void>
  deleteTask: (id: string) => Promise<void>
  toggleTask: (id: string, enabled: boolean) => Promise<void>
  runTaskNow: (id: string) => Promise<void>
}

export const useSchedulerStore = create<SchedulerState>()(
  immer((set, get) => ({
    tasks: [],
    isLoading: false,
    loadError: null,

    loadTasks: async () => {
      set(s => { s.isLoading = true; s.loadError = null })
      try {
        const tasks = await ipc.api.listTasks()
        set(s => { s.tasks = tasks })
      } catch (err) {
        set(s => { s.loadError = err instanceof Error ? err.message : 'Failed to load tasks' })
      } finally {
        set(s => { s.isLoading = false })
      }
    },

    saveTask: async (task) => {
      const saved = await ipc.api.saveTask(task)
      set(s => {
        const idx = s.tasks.findIndex(t => t.id === saved.id)
        if (idx >= 0) s.tasks[idx] = saved
        else s.tasks.push(saved)
      })
    },

    deleteTask: async (id) => {
      // Optimistic update
      const prev = get().tasks
      set(s => { s.tasks = s.tasks.filter(t => t.id !== id) })
      try {
        await ipc.api.deleteTask(id)
      } catch (err) {
        // Rollback on failure
        set(s => {
          s.tasks = prev
          s.loadError = err instanceof Error ? err.message : 'Failed to delete task'
        })
      }
    },

    toggleTask: async (id, enabled) => {
      await ipc.api.toggleTask(id, enabled)
      set(s => {
        const t = s.tasks.find(t => t.id === id)
        if (t) t.enabled = enabled
      })
    },

    runTaskNow: async (id) => {
      await ipc.api.runTaskNow(id)
    },
  }))
)

// Helpers
export function describeSchedule(s: ScheduleFrequency): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const pad = (n: number) => String(n).padStart(2, '0')
  const anyS = s as any
  switch (s.type) {
    case 'daily': {
      // Handle old format (hour/minute) and new format (times array)
      const times = Array.isArray(anyS.times) && anyS.times.length > 0
        ? anyS.times.map((t: TimeSlot) => `${pad(t.hour)}:${pad(t.minute)}`).join(', ')
        : typeof anyS.hour === 'number' ? `${pad(anyS.hour)}:${pad(anyS.minute ?? 0)}` : '?'
      return `Every day at ${times}`
    }
    case 'weekly': {
      const times = Array.isArray(anyS.times) && anyS.times.length > 0
        ? anyS.times.map((t: TimeSlot) => `${pad(t.hour)}:${pad(t.minute)}`).join(', ')
        : typeof anyS.hour === 'number' ? `${pad(anyS.hour)}:${pad(anyS.minute ?? 0)}` : '?'
      return `Every ${days[s.dayOfWeek]} at ${times}`
    }
    case 'interval':
      return `Every ${s.minutes} minute${s.minutes > 1 ? 's' : ''}`
  }
}
