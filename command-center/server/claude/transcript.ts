/**
 * Reading Claude Code's transcripts (`<home>/projects/<folder>/<session id>.jsonl`, R-CL-21) from the
 * end only (R-OS-50), skipping any line that does not parse yet (R-OS-52). Ported from the POC's
 * `readTranscript` and `describeTool` (architecture §5.1).
 */
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { readHead, readTail } from '../host/files.ts'
import { claudeHome } from '../host/paths.ts'

/** How much of the end of a transcript is read on each poll. */
export const TAIL_BYTES = 192 * 1024
/** How much of the start is read to find the first message. */
const HEAD_BYTES = 64 * 1024

export interface TranscriptInfo {
  /** What Claude is doing now, e.g. "Editing calc.py"; undefined before its first step. */
  activity?: string
  /** The last text Claude wrote, trimmed. */
  lastText?: string
  /** Claude's last entry is text with no tool call or user entry after it: it handed the turn back. */
  endedTurn: boolean
  /** When the file last changed, in epoch milliseconds. */
  lastActivityAt: number
  /** Tool calls seen in the part that was read. */
  turns: number
}

/** How much of the end of a transcript a conversation is rebuilt from. */
export const CONVERSATION_BYTES = 8 * 1024 * 1024

const SESSION_ID = /^[\w-]{1,128}$/
const transcriptPaths = new Map<string, string>()

/** The `projects/` folders to search in `home` or each of `homes`: each one that exists, once by real path. With shared history (T21.02) an account's `projects` is System default's folder seen through a link. */
export async function transcriptRoots(home: string | readonly string[]): Promise<string[]> {
  const roots: string[] = []
  const seen = new Set<string>()
  for (const h of typeof home === 'string' ? [home] : home) {
    const root = path.join(h, 'projects')
    // A home that is not made yet (an account just added) has no projects folder: nothing to read there.
    const real = await fs.realpath(root).catch(() => undefined)
    if (real === undefined) continue
    const key = process.platform === 'win32' ? real.toLowerCase() : real
    if (seen.has(key)) continue
    seen.add(key)
    roots.push(root)
  }
  return roots
}

/** The transcript file for a session id under Claude's home (or the first of the homes that has it), or undefined until Claude has saved it. Paths are cached. */
export async function findTranscript(id: string, home: string | readonly string[] = claudeHome().path): Promise<string | undefined> {
  if (!SESSION_ID.test(id)) return undefined
  const key = JSON.stringify([typeof home === 'string' ? [home] : home, id])
  const cached = transcriptPaths.get(key)
  if (cached && existsSync(cached)) return cached
  for (const root of await transcriptRoots(home)) {
    for (const dir of await fs.readdir(root).catch(() => [] as string[])) {
      const file = path.join(root, dir, `${id}.jsonl`)
      if (existsSync(file)) {
        transcriptPaths.set(key, file)
        return file
      }
    }
  }
  transcriptPaths.delete(key)
}

/** A short line for a tool call: "Reading calc.py", "Running npm test". */
export function describeTool(name: string, input: Record<string, unknown> = {}): string {
  // win32 basename splits on both separators, so a Windows path reads the same on every platform.
  const file = typeof input.file_path === 'string' ? path.win32.basename(input.file_path) : undefined
  switch (name) {
    case 'Read':
      return `Reading ${file ?? 'a file'}`
    case 'Edit':
    case 'MultiEdit':
    case 'Write':
      return `Editing ${file ?? 'a file'}`
    case 'Bash':
    case 'PowerShell':
      return `Running ${String(input.command ?? '').split('\n')[0].slice(0, 48)}`
    case 'Grep':
    case 'Glob':
      return `Searching for ${String(input.pattern ?? '').slice(0, 40)}`
    case 'WebSearch':
    case 'WebFetch':
      return 'Searching the web'
    default:
      return `Using ${name}`
  }
}

interface Entry {
  type?: string
  isMeta?: boolean
  isSidechain?: boolean
  timestamp?: string
  message?: { content?: unknown }
}

interface Content {
  type?: string
  name?: string
  input?: Record<string, unknown>
  text?: string
}

/** The latest activity, the last text and whether Claude ended its turn, from the end of a transcript. */
export async function readTranscriptTail(file: string): Promise<TranscriptInfo> {
  const { mtimeMs } = await fs.stat(file)
  const info: TranscriptInfo = { endedTurn: false, lastActivityAt: mtimeMs, turns: 0 }
  for (const line of await readTail(file, TAIL_BYTES)) {
    let entry: Entry
    try {
      entry = JSON.parse(line) as Entry
    } catch {
      continue
    }
    if (entry.type === 'user' && !entry.isMeta) info.endedTurn = false
    if (entry.type !== 'assistant' || !Array.isArray(entry.message?.content)) continue
    for (const c of entry.message.content as Content[]) {
      if (c.type === 'tool_use' && typeof c.name === 'string') {
        info.turns++
        info.activity = describeTool(c.name, c.input)
        info.endedTurn = false
      } else if (c.type === 'text' && typeof c.text === 'string' && c.text.trim()) {
        info.lastText = c.text.trim()
        info.activity = 'Writing a reply'
        info.endedTurn = true
      }
    }
  }
  return info
}

/** Whether Claude did anything (a tool call or some text) at or after `since`: what tells a run that never got going from one that stopped midway (T07.07). */
export async function claudeActedSince(file: string, since: number): Promise<boolean> {
  for (const line of await readTail(file, TAIL_BYTES)) {
    let entry: Entry
    try {
      entry = JSON.parse(line) as Entry
    } catch {
      continue
    }
    if (entry.type !== 'assistant' || !Array.isArray(entry.message?.content) || Date.parse(entry.timestamp ?? '') < since) continue
    if ((entry.message.content as Content[]).some((c) => c.type === 'tool_use' || (c.type === 'text' && !!c.text?.trim()))) return true
  }
  return false
}

/** The text of the first message Juan sent in a session, trimmed; undefined until one is saved. Matches a pending launch to its session (R-CL-11). */
export async function firstUserMessage(file: string): Promise<string | undefined> {
  for (const line of await readHead(file, HEAD_BYTES)) {
    let entry: Entry
    try {
      entry = JSON.parse(line) as Entry
    } catch {
      continue
    }
    if (entry.type !== 'user' || entry.isMeta) continue
    const text = textOf(entry.message?.content)
    if (text) return text
  }
}

/** The text of a message's content, trimmed: the string itself, or its text blocks joined. Tool calls and results have none. */
function textOf(content: unknown): string {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  return (content as Content[])
    .flatMap((c) => (c.type === 'text' && typeof c.text === 'string' ? [c.text] : []))
    .join('\n')
    .trim()
}

/** One thing said in a conversation, as the transcript has it. */
export interface Said {
  from: 'you' | 'claude'
  text: string
  at: number
}

/**
 * What Juan and Claude said, in order, from the end of a transcript (R-CL-41). Tool calls and results are
 * left out. A turn's answer is the last text Claude wrote in it, which is what `claude -p` returns as its result.
 */
export async function readConversation(file: string): Promise<Said[]> {
  const said: Said[] = []
  /** The index in `said` of Claude's answer in the turn being read. */
  let answer: number | undefined
  for (const line of await readTail(file, CONVERSATION_BYTES)) {
    let entry: Entry
    try {
      entry = JSON.parse(line) as Entry
    } catch {
      continue
    }
    if (entry.isMeta || entry.isSidechain || (entry.type !== 'user' && entry.type !== 'assistant')) continue
    const at = Date.parse(entry.timestamp ?? '')
    const text = textOf(entry.message?.content)
    if (Number.isNaN(at) || !text) continue
    if (entry.type === 'user') {
      said.push({ from: 'you', text, at })
      answer = undefined
    } else if (answer === undefined) {
      answer = said.push({ from: 'claude', text, at }) - 1
    } else {
      said[answer] = { from: 'claude', text, at }
    }
  }
  return said
}
