import * as fs from 'fs'
import * as path from 'path'
import { PATHS } from '../utils/paths'
import type { Skill } from '../../src/types/skill'

interface PluginEntry {
  scope: string
  installPath: string
  version: string
}

interface InstalledPluginsFile {
  version?: number
  plugins?: Record<string, PluginEntry[]>
}

export class SkillsService {
  async listSkills(): Promise<Skill[]> {
    const skills: Skill[] = []
    const seen = new Set<string>()

    const enabled = this.getEnabledPlugins()

    // ── 1. User-created skills in ~/.claude/skills/<name>/SKILL.md ──────────
    if (fs.existsSync(PATHS.skillsDir)) {
      for (const dir of fs.readdirSync(PATHS.skillsDir, { withFileTypes: true })) {
        if (!dir.isDirectory()) continue
        const skillMd = path.join(PATHS.skillsDir, dir.name, 'SKILL.md')
        if (fs.existsSync(skillMd)) {
          seen.add(dir.name)
          skills.push({
            name: dir.name,
            content: fs.readFileSync(skillMd, 'utf-8'),
            enabled: enabled.has(dir.name),
          })
        }
      }
    }

    // ── 2. Installed plugins from installed_plugins.json ────────────────────
    if (!fs.existsSync(PATHS.installedPlugins)) return skills

    let pluginsFile: InstalledPluginsFile = {}
    try {
      pluginsFile = JSON.parse(fs.readFileSync(PATHS.installedPlugins, 'utf-8'))
    } catch { return skills }

    const pluginsMap = pluginsFile.plugins ?? {}

    for (const [pluginKey, entries] of Object.entries(pluginsMap)) {
      if (!Array.isArray(entries) || entries.length === 0) continue
      const entry = entries[0]  // take latest install
      const installPath = entry.installPath
      if (!installPath || !fs.existsSync(installPath)) continue

      // Find SKILL.md files: look in `skills/*/SKILL.md` and `.claude/skills/*/SKILL.md`
      const searchRoots = [
        path.join(installPath, 'skills'),
        path.join(installPath, '.claude', 'skills'),
      ]

      for (const root of searchRoots) {
        if (!fs.existsSync(root)) continue
        for (const dir of fs.readdirSync(root, { withFileTypes: true })) {
          if (!dir.isDirectory()) continue
          const skillMd = path.join(root, dir.name, 'SKILL.md')
          if (!fs.existsSync(skillMd)) continue
          if (seen.has(dir.name)) continue

          seen.add(dir.name)
          skills.push({
            name: dir.name,
            content: fs.readFileSync(skillMd, 'utf-8'),
            enabled: enabled.has(dir.name),
          })
        }
      }
    }

    return skills
  }

  async toggleSkill(name: string, enabled: boolean): Promise<void> {
    const settings = this.readSettings()
    // enabledPlugins is an object map { name: true } or array - normalise to object
    const current = this.getEnabledPluginsRaw(settings)
    if (enabled) {
      current[name] = true
    } else {
      delete current[name]
    }
    this.writeSettings({ ...settings, enabledPlugins: current })
  }

  async saveSkill(name: string, content: string): Promise<void> {
    const skillDir = path.join(PATHS.skillsDir, name)
    fs.mkdirSync(skillDir, { recursive: true })
    fs.writeFileSync(path.join(skillDir, 'SKILL.md'), content, 'utf-8')
  }

  async deleteSkill(name: string): Promise<void> {
    const skillDir = path.join(PATHS.skillsDir, name)
    if (fs.existsSync(skillDir)) {
      fs.rmSync(skillDir, { recursive: true })
    }
    await this.toggleSkill(name, false)
  }

  // Returns Set of enabled skill names
  private getEnabledPlugins(): Set<string> {
    try {
      const settings = this.readSettings()
      return new Set(Object.keys(this.getEnabledPluginsRaw(settings)))
    } catch {
      return new Set()
    }
  }

  // enabledPlugins can be object {key: true} or array [key]
  private getEnabledPluginsRaw(settings: Record<string, unknown>): Record<string, true> {
    const ep = settings.enabledPlugins
    if (!ep) return {}
    if (Array.isArray(ep)) {
      return Object.fromEntries((ep as string[]).map(k => [k, true as const]))
    }
    if (typeof ep === 'object') return ep as Record<string, true>
    return {}
  }

  private readSettings(): Record<string, unknown> {
    if (!fs.existsSync(PATHS.settingsFile)) return {}
    try {
      return JSON.parse(fs.readFileSync(PATHS.settingsFile, 'utf-8'))
    } catch {
      return {}
    }
  }

  private writeSettings(settings: Record<string, unknown>) {
    fs.mkdirSync(path.dirname(PATHS.settingsFile), { recursive: true })
    fs.writeFileSync(PATHS.settingsFile, JSON.stringify(settings, null, 2), 'utf-8')
  }
}

export const skillsService = new SkillsService()
