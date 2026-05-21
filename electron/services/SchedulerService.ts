import * as fs from 'fs'
import * as path from 'path'
import { EventEmitter } from 'events'
import { Notification } from 'electron'
import * as cron from 'node-cron'
import { v4 as uuidv4 } from 'uuid'
import type { ScheduledTask, ScheduleFrequency } from '../../src/types/scheduler'

const CONFIG_PATH = path.join(
  process.env['HOME'] || '/tmp',
  '.claude',
  'scheduled-tasks.json'
)

function frequencyToCrons(schedule: ScheduleFrequency): string[] {
  switch (schedule.type) {
    case 'daily':
      return schedule.times.map(t => `${t.minute} ${t.hour} * * *`)
    case 'weekly':
      return schedule.times.map(t => `${t.minute} ${t.hour} * * ${schedule.dayOfWeek}`)
    case 'interval':
      return [`*/${schedule.minutes} * * * *`]
  }
}

/** Migrate old single-time format to times array */
function migrateTasks(tasks: any[]): ScheduledTask[] {
  return tasks.map(t => {
    if (!t.schedule) return t
    const s = t.schedule
    if ((s.type === 'daily' || s.type === 'weekly') && typeof s.hour === 'number') {
      // Old format: { type, hour, minute } → new: { type, times: [{hour, minute}] }
      const { hour, minute, ...rest } = s
      t = { ...t, schedule: { ...rest, times: [{ hour, minute }] } }
    }
    return t
  })
}

export class SchedulerService extends EventEmitter {
  private tasks: ScheduledTask[] = []
  // Multiple cron jobs per task (one per time slot)
  private cronJobs = new Map<string, cron.ScheduledTask[]>()

  constructor() {
    super()
    this.load()
  }

  private load() {
    try {
      if (fs.existsSync(CONFIG_PATH)) {
        const raw = fs.readFileSync(CONFIG_PATH, 'utf-8')
        const parsed = JSON.parse(raw)
        const migrated = migrateTasks(parsed)
        this.tasks = migrated
        // Persist migration if anything changed
        if (JSON.stringify(parsed) !== JSON.stringify(migrated)) {
          this.save()
        }
      }
    } catch {
      this.tasks = []
    }
    this.rescheduleAll()
  }

  private save() {
    try {
      fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true })
      fs.writeFileSync(CONFIG_PATH, JSON.stringify(this.tasks, null, 2), 'utf-8')
    } catch (err) {
      console.error('[Scheduler] Failed to save:', err)
    }
  }

  private rescheduleAll() {
    for (const jobs of this.cronJobs.values()) jobs.forEach(j => j.stop())
    this.cronJobs.clear()
    for (const task of this.tasks) {
      if (task.enabled) this.scheduleTask(task)
    }
  }

  private scheduleTask(task: ScheduledTask) {
    const existing = this.cronJobs.get(task.id)
    if (existing) { existing.forEach(j => j.stop()); this.cronJobs.delete(task.id) }

    const exprs = frequencyToCrons(task.schedule)
    const jobs: cron.ScheduledTask[] = []
    for (const expr of exprs) {
      try {
        // Use task.id in the callback — look up live task at run time so sessionId is always fresh
        const job = cron.schedule(expr, () => this.runTaskById(task.id))
        jobs.push(job)
      } catch (err) {
        console.error('[Scheduler] Invalid cron for task', task.id, expr, err)
      }
    }
    if (jobs.length > 0) this.cronJobs.set(task.id, jobs)
  }

  private runTaskById(taskId: string) {
    // Always look up the live task so we get the latest sessionId after setTaskSession()
    const task = this.tasks.find(t => t.id === taskId)
    if (!task) return
    this.runTask(task)
  }

  private runTask(task: ScheduledTask) {
    const channelId = `scheduler-${task.id}-${Date.now()}`
    console.log(`[Scheduler] Running task "${task.name}" (${task.id}), channelId: ${channelId}, existingSession: ${task.sessionId ?? 'none'}`)

    const t = this.tasks.find(t => t.id === task.id)
    if (t) { t.lastRunAt = Date.now(); this.save() }

    this.emit('task-triggered', {
      task,
      channelId,
      taskCwd: task.cwd,
      taskPrompt: task.prompt,
      taskSessionId: task.sessionId,
    })

    if (Notification.isSupported()) {
      const notif = new Notification({
        title: `ClaudeDesk: ${task.name}`,
        body: task.prompt.slice(0, 100),
      })
      notif.on('click', () => this.emit('notification-click', { channelId }))
      notif.show()
    }
  }

  listTasks(): ScheduledTask[] {
    return this.tasks
  }

  saveTask(task: Omit<ScheduledTask, 'id' | 'createdAt'> & { id?: string }): ScheduledTask {
    const existing = this.tasks.findIndex(t => t.id === task.id)
    let saved: ScheduledTask

    if (existing >= 0 && task.id) {
      saved = { ...this.tasks[existing], ...task, id: task.id }
      this.tasks[existing] = saved
      const oldJobs = this.cronJobs.get(task.id)
      if (oldJobs) { oldJobs.forEach(j => j.stop()); this.cronJobs.delete(task.id) }
    } else {
      saved = { ...task, id: uuidv4(), createdAt: Date.now() } as ScheduledTask
      this.tasks.push(saved)
    }

    this.save()
    if (saved.enabled) this.scheduleTask(saved)
    return saved
  }

  /** Called by IPC layer after a run completes — persists the CLI-assigned session ID */
  setTaskSession(taskId: string, sessionId: string) {
    const task = this.tasks.find(t => t.id === taskId)
    if (task) {
      task.sessionId = sessionId
      this.save()
      console.log(`[Scheduler] Task "${task.name}" bound to session ${sessionId}`)
    }
  }

  /** Immediately trigger a task by ID (e.g. from a "Run Now" button) */
  runTaskNow(id: string) {
    this.runTaskById(id)
  }

  /** Stop all cron jobs (call on app quit) */
  stopAll() {
    for (const jobs of this.cronJobs.values()) jobs.forEach(j => j.stop())
    this.cronJobs.clear()
  }

  deleteTask(id: string) {
    const jobs = this.cronJobs.get(id)
    if (jobs) { jobs.forEach(j => j.stop()); this.cronJobs.delete(id) }
    this.tasks = this.tasks.filter(t => t.id !== id)
    this.save()
  }

  toggleTask(id: string, enabled: boolean) {
    const task = this.tasks.find(t => t.id === id)
    if (!task) return
    task.enabled = enabled
    this.save()

    const jobs = this.cronJobs.get(id)
    if (jobs) { jobs.forEach(j => j.stop()); this.cronJobs.delete(id) }
    if (enabled) this.scheduleTask(task)
  }
}

export const schedulerService = new SchedulerService()
