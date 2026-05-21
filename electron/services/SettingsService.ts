import { app } from 'electron'
import * as fs from 'fs'
import * as path from 'path'
import type { AppSettings } from '../../src/types/settings'
import { DEFAULT_SETTINGS } from '../../src/types/settings'

export class SettingsService {
  private settingsPath: string
  private cache: AppSettings

  constructor() {
    const userDataPath = app.getPath('userData')
    this.settingsPath = path.join(userDataPath, 'settings.json')
    this.cache = this.load()
  }

  /** 同步读取缓存中的设置（含默认值兜底） */
  get(): AppSettings {
    return this.cache
  }

  /** 合并更新设置，写入磁盘，应用副作用 */
  set(partial: Partial<AppSettings>): AppSettings {
    this.cache = { ...this.cache, ...partial }
    this.persist()
    this.applyEffects(partial)
    return this.cache
  }

  /** 从磁盘读取，merge DEFAULT_SETTINGS 兜底缺失字段 */
  private load(): AppSettings {
    try {
      const raw = fs.readFileSync(this.settingsPath, 'utf-8')
      const parsed = JSON.parse(raw) as Partial<AppSettings>
      return { ...DEFAULT_SETTINGS, ...parsed }
    } catch {
      // 文件不存在或解析失败 — 使用默认设置
      return { ...DEFAULT_SETTINGS }
    }
  }

  /** 将当前缓存写入磁盘 */
  private persist() {
    try {
      const dir = path.dirname(this.settingsPath)
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(this.settingsPath, JSON.stringify(this.cache, null, 2), 'utf-8')
    } catch (err) {
      console.error('[SettingsService] Failed to persist settings:', err)
    }
  }

  /** 应用需要立即生效的副作用 */
  private applyEffects(partial: Partial<AppSettings>) {
    if ('launchOnStartup' in partial) {
      app.setLoginItemSettings({ openAtLogin: !!partial.launchOnStartup })
    }
  }
}

export const settingsService = new SettingsService()
