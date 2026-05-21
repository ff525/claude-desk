import { spawn, ChildProcess } from 'child_process'
import { EventEmitter } from 'events'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import type { StreamEvent, ImageAttachment } from '../../src/types/ipc'

interface CliTask {
  process: ChildProcess
  channelId: string
  aborted: boolean
}

export class CliService extends EventEmitter {
  private tasks = new Map<string, CliTask>()

  send(channelId: string, prompt: string, mode: 'new' | 'resume' | 'fork', sessionId?: string, cwd?: string, images?: ImageAttachment[]) {
    // Abort any existing task on this channel
    this.abort(channelId)

    const hasImages = images && images.length > 0

    // When there are images, use --input-format stream-json and write to stdin.
    // IMPORTANT: --input-format must come BEFORE -p, otherwise -p consumes
    // '--input-format' as its prompt argument and stdin is ignored.
    const args = ['--output-format', 'stream-json', '--verbose']

    if (hasImages) {
      // stdin carries the full content array; -p enables print/non-interactive mode
      args.push('--input-format', 'stream-json', '-p')
    } else {
      // Plain text: pass prompt as CLI argument (existing behaviour)
      args.push('-p', prompt)
    }

    if (mode === 'resume' && sessionId) {
      args.unshift('--resume', sessionId)
    } else if (mode === 'fork' && sessionId) {
      args.unshift('--resume', sessionId, '--fork-session')
    }

    const env = { ...process.env }
    delete env['CLAUDECODE']
    // Electron may not inherit the user's full PATH; inject common install locations
    const extraPaths = [
      path.join(os.homedir(), '.local', 'bin'),
      '/usr/local/bin',
      '/opt/homebrew/bin',
      '/opt/homebrew/sbin',
    ]
    const currentPath = env['PATH'] || ''
    env['PATH'] = [...extraPaths, currentPath].filter(Boolean).join(':')

    // Expand ~ and reject paths that can't be resolved (to avoid ENOENT on spawn)
    const resolveCwd = (p?: string): string | undefined => {
      if (!p) return undefined
      const home = os.homedir()
      const expanded = p.startsWith('~') ? home + p.slice(1) : p
      try {
        if (fs.existsSync(expanded)) return expanded
      } catch {}
      return home || undefined
    }

    const child = spawn('claude', args, {
      env,
      cwd: resolveCwd(cwd),
      stdio: [hasImages ? 'pipe' : 'ignore', 'pipe', 'pipe']
    })

    console.log(`[CliService][${channelId}] spawning claude with args:`, JSON.stringify(args))
    console.log(`[CliService][${channelId}] hasImages:`, hasImages, 'stdin mode:', hasImages ? 'pipe' : 'ignore')

    // When using stream-json input, write the message to stdin
    if (hasImages && child.stdin) {
      const contentArr: object[] = []
      if (prompt) {
        contentArr.push({ type: 'text', text: prompt })
      }
      for (const img of images!) {
        contentArr.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: img.mimeType,
            data: img.dataUrl.split(',')[1],  // strip "data:image/png;base64," prefix
          }
        })
      }
      const stdinMsg = JSON.stringify({
        type: 'user',
        message: { role: 'user', content: contentArr }
      })
      console.log(`[CliService][${channelId}] writing to stdin, length=${stdinMsg.length}, preview:`, stdinMsg.slice(0, 200))
      child.stdin.write(stdinMsg + '\n', (err) => {
        if (err) console.error(`[CliService][${channelId}] stdin write error:`, err)
        else console.log(`[CliService][${channelId}] stdin write OK, ending stdin`)
        child.stdin!.end()
      })
    }

    this.tasks.set(channelId, { process: child, channelId, aborted: false })

    let buffer = ''
    let stderrBuffer = ''
    let resultEmitted = false
    let spawnError = false

    child.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const line of lines) {
        if (line.trim()) console.log(`[CliService][${channelId}] stdout line:`, line.slice(0, 120))
        this.parseLine(channelId, line, () => { resultEmitted = true })
      }
    })

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      console.warn(`[CliService][${channelId}] stderr:`, text)
      stderrBuffer += text
    })

    child.on('close', (code) => {
      console.log(`[CliService][${channelId}] process closed, exit code:`, code)
      // Flush remaining buffer
      if (buffer.trim()) {
        this.parseLine(channelId, buffer, () => { resultEmitted = true })
        buffer = ''
      }
      // Bug #5 fix: read aborted flag before deleting from map
      const wasAborted = this.tasks.get(channelId)?.aborted ?? false
      this.tasks.delete(channelId)

      if (spawnError || wasAborted) return  // spawn error or user abort — no spurious error event

      if (!resultEmitted) {
        if (code !== 0) {
          // Non-zero exit with no JSON result — report the error
          this.emit('stream-event', {
            type: 'error',
            channelId,
            data: { error: stderrBuffer || `CLI process exited with code ${code}` }
          } as StreamEvent)
        } else {
          // Clean exit but no result line parsed (unexpected) — emit synthetic result
          this.emit('stream-event', {
            type: 'result',
            channelId,
            data: { subtype: 'complete', exitCode: code }
          } as StreamEvent)
        }
      }
    })

    child.on('error', (err) => {
      console.error(`[CliService][${channelId}] spawn error:`, err.message)
      this.tasks.delete(channelId)
      spawnError = true
      this.emit('stream-event', {
        type: 'error',
        channelId,
        data: { error: err.message }
      } as StreamEvent)
    })
  }

  abort(channelId: string) {
    const task = this.tasks.get(channelId)
    if (task) {
      // Bug #5 fix: set aborted flag so close handler doesn't emit a spurious error event.
      // Do NOT delete from tasks here — let the close handler do it after reading the flag.
      task.aborted = true
      task.process.kill('SIGTERM')
    }
  }

  abortAll() {
    for (const channelId of this.tasks.keys()) {
      this.abort(channelId)
    }
  }

  private parseLine(channelId: string, line: string, onResult?: () => void) {
    const trimmed = line.trim()
    if (!trimmed) return

    try {
      const parsed = JSON.parse(trimmed)
      const type = parsed.type || 'unknown'
      if (type === 'result' && onResult) onResult()
      this.emit('stream-event', {
        type,
        channelId,
        data: parsed
      } as StreamEvent)
    } catch {
      // Not JSON, ignore
    }
  }
}

export const cliService = new CliService()

