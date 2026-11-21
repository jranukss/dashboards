/**
 * A session's conversation for the drawer (R-CL-24, R-CL-33): what Juan said, what Claude wrote, and each tool call as one line
 * ("Edited calc.py"), rebuilt from the end of the transcript and served a page at a time, newest first.
 */
import path from 'node:path'
import { readTail } from '../host/files.ts'
import { CONVERSATION_BYTES } from './transcript.ts'

/** Messages in one page. */
export const PAGE_SIZE = 50

/** One line of the conversation. `i` is its place in the transcript, which never changes while the file grows. */
export interface Line {
  i: number
  from: 'you' | 'claude' | 'tool'
  text: string
  at: number
  /** The tool's name, on a `tool` line. */
  tool?: string
}

export interface Page {
  lines: Line[]
  /** Where the page before this one ends: pass it as `before`. Undefined when this page starts the conversation. */
  earlier?: number
}

interface Block {
  type?: string
  name?: string
  input?: Record<string, unknown>
  text?: string
}

interface Entry {
  type?: string
  isMeta?: boolean
  isSidechain?: boolean
  timestamp?: string
  message?: { content?: unknown }
}

/** A tool call as a finished step: "Edited calc.py", "Ran npm test". Never the call's JSON. */
export function stepOf(name: string, input: Record<string, unknown> = {}): string {
  // win32 basename splits on both separators, so a Windows path reads the same on every platform.
  const file = typeof input.file_path === 'string' ? path.win32.basename(input.file_path) : undefined
  switch (name) {
    case 'Read':
      return `Read ${file ?? 'a file'}`
    case 'Edit':
    case 'MultiEdit':
    case 'Write':
      return `Edited ${file ?? 'a file'}`
    case 'Bash':
    case 'PowerShell':
      return `Ran ${String(input.command ?? '').split('\n')[0]!.slice(0, 48)}`
    case 'Grep':
    case 'Glob':
      return `Searched for ${String(input.pattern ?? '').slice(0, 40)}`
    case 'WebSearch':
    case 'WebFetch':
      return 'Searched the web'
    default:
      return `Used ${name}`
  }
}

function linesOf(entry: Entry, at: number): Omit<Line, 'i'>[] {
  const content = entry.message?.content
  if (entry.type === 'user') {
    const text = typeof content === 'string' ? content.trim() : Array.isArray(content) ? (content as Block[]).flatMap((b) => (b.type === 'text' && typeof b.text === 'string' ? [b.text] : [])).join('\n').trim() : ''
    return text ? [{ from: 'you', text, at }] : []
  }
  if (!Array.isArray(content)) return []
  return (content as Block[]).flatMap((b): Omit<Line, 'i'>[] => {
    if (b.type === 'text' && typeof b.text === 'string' && b.text.trim()) return [{ from: 'claude', text: b.text.trim(), at }]
    if (b.type === 'tool_use' && typeof b.name === 'string') return [{ from: 'tool', text: stepOf(b.name, b.input), at, tool: b.name }]
    return []
  })
}

/** Every line of a transcript, in order, from the end of the file. A line that does not parse yet is skipped (R-OS-52). */
export async function readLines(file: string): Promise<Line[]> {
  const all: Line[] = []
  for (const raw of await readTail(file, CONVERSATION_BYTES)) {
    let entry: Entry
    try {
      entry = JSON.parse(raw) as Entry
    } catch {
      continue
    }
    if (entry.isMeta || entry.isSidechain || (entry.type !== 'user' && entry.type !== 'assistant')) continue
    const at = Date.parse(entry.timestamp ?? '')
    if (Number.isNaN(at)) continue
    for (const line of linesOf(entry, at)) all.push({ ...line, i: all.length })
  }
  return all
}

/** The page of `PAGE_SIZE` lines that ends before `before` (the end of the conversation when it is not given). */
export function pageOf(all: readonly Line[], before?: number): Page {
  const end = before === undefined ? all.length : Math.min(before, all.length)
  const start = Math.max(0, end - PAGE_SIZE)
  return { lines: all.slice(start, end), ...(start > 0 && { earlier: start }) }
}
