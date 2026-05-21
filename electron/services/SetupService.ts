import { execFileSync, spawn } from 'child_process'
import { EventEmitter } from 'events'
import * as os from 'os'
import * as path from 'path'

const extraPaths = [
  path.join(os.homedir(), '.local', 'bin'),
  '/usr/local/bin',
  '/opt/homebrew/bin',
  '/opt/homebrew/sbin',
]

function augmentedEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env }
  const currentPath = env['PATH'] || ''
  env['PATH'] = [...extraPaths, currentPath].filter(Boolean).join(':')
  return env
}

export interface SetupStatus {
  nodeInstalled: boolean
  nodeVersion?: string
  claudeInstalled: boolean
}

export class SetupService extends EventEmitter {
  private _status: SetupStatus | null = null

  check(): SetupStatus {
    if (this._status) return this._status
    const env = augmentedEnv()
    let nodeInstalled = false
    let nodeVersion: string | undefined
    let claudeInstalled = false

    try {
      const v = execFileSync('node', ['--version'], { env, timeout: 5000 }).toString().trim()
      nodeInstalled = true
      nodeVersion = v
    } catch {}

    try {
      execFileSync('claude', ['--version'], { env, timeout: 5000 })
      claudeInstalled = true
    } catch {}

    this._status = { nodeInstalled, nodeVersion, claudeInstalled }
    console.log('[SetupService] check():', this._status)
    return this._status
  }

  installCli() {
    const env = augmentedEnv()
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
    console.log('[SetupService] Starting npm install -g @anthropic-ai/claude-code')

    const child = spawn(npmCmd, ['install', '-g', '@anthropic-ai/claude-code'], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    const emitLine = (text: string) => {
      for (const line of text.split('\n')) {
        if (line.trim()) this.emit('install-progress', line)
      }
    }

    child.stdout?.on('data', (c: Buffer) => emitLine(c.toString()))
    child.stderr?.on('data', (c: Buffer) => emitLine(c.toString()))

    child.on('close', (code) => {
      if (code === 0) {
        // Invalidate cache so next check() re-detects
        this._status = null
        console.log('[SetupService] install succeeded')
        this.emit('install-done', { success: true })
      } else {
        console.error('[SetupService] install failed, exit code:', code)
        this.emit('install-done', { success: false, error: `npm exited with code ${code}` })
      }
    })

    child.on('error', (err) => {
      console.error('[SetupService] spawn error:', err.message)
      this.emit('install-done', { success: false, error: err.message })
    })
  }
}

export const setupService = new SetupService()
