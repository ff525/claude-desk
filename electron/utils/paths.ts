import * as os from 'os'
import * as path from 'path'

const HOME = os.homedir()
const CLAUDE_DIR = path.join(HOME, '.claude')
const CLAUDE_INTERNAL_DIR = path.join(HOME, '.claude-internal')

export const PATHS = {
  claudeDir: CLAUDE_DIR,
  claudeInternalDir: CLAUDE_INTERNAL_DIR,

  // History
  historyFile: path.join(CLAUDE_INTERNAL_DIR, 'history.jsonl'),

  // Sessions
  projectsDir: path.join(CLAUDE_INTERNAL_DIR, 'projects'),

  // Skills / plugins
  pluginsDir: path.join(CLAUDE_DIR, 'plugins'),
  installedPlugins: path.join(CLAUDE_DIR, 'plugins', 'installed_plugins.json'),
  settingsFile: path.join(CLAUDE_DIR, 'settings.json'),
  skillsDir: path.join(CLAUDE_DIR, 'skills'),

  // Helpers
  sessionFile: (sessionId: string, projectHash: string) =>
    path.join(CLAUDE_DIR, 'projects', projectHash, `${sessionId}.jsonl`),
}
