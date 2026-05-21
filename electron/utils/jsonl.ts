import * as fs from 'fs'
import * as readline from 'readline'

export async function readJsonlFile<T>(filePath: string): Promise<T[]> {
  if (!fs.existsSync(filePath)) return []

  const results: T[] = []
  const rl = readline.createInterface({
    input: fs.createReadStream(filePath),
    crlfDelay: Infinity
  })

  for await (const line of rl) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      results.push(JSON.parse(trimmed) as T)
    } catch {
      // skip malformed lines
    }
  }

  return results
}

export function parseJsonlLine<T>(line: string): T | null {
  const trimmed = line.trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed) as T
  } catch {
    return null
  }
}
