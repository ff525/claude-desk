// Scheduled task type definitions

export type TimeSlot = { hour: number; minute: number }

export type ScheduleFrequency =
  | { type: 'daily'; times: TimeSlot[] }
  | { type: 'weekly'; dayOfWeek: number; times: TimeSlot[] }
  | { type: 'interval'; minutes: number }

export interface ScheduledTask {
  id: string
  name: string
  enabled: boolean
  schedule: ScheduleFrequency
  prompt: string
  cwd: string
  createdAt: number
  lastRunAt?: number
  sessionId?: string  // Claude session ID — all runs share one conversation
}
