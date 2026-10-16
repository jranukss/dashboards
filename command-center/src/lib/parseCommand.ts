import type { Meeting, Owner, Priority, Project, Status, Task } from '../state/types'
import { nextWeekday, todayISO } from './util'

/**
 * Turns a plain-English command into an action.
 * Stand-in for the real thing, where `claude -p` does this and returns the same shape.
 */
export type Parsed =
  | { kind: 'addTask'; title: string; projectId?: string; due?: string; owner: Owner; priority?: Priority; run: boolean }
  | { kind: 'run'; taskId?: string; query: string }
  | { kind: 'move'; taskId?: string; status: Status; query: string }
  | { kind: 'open'; target: { name: 'project'; projectId: string } | { name: 'sync' } | { name: 'due' } | { name: 'home' } | { name: 'general' } }
  /** Tell the weekly sync assistant something. */
  | { kind: 'sync'; text: string }
  /** Start a conversation with Claude as a new general task. */
  | { kind: 'chat'; title: string }
  | { kind: 'unknown' }

interface Ctx {
  projects: Project[]
  tasks: Task[]
  meetings: Meeting[]
  now: number
}

const STOP = new Set(['the', 'a', 'an', 'to', 'for', 'and', 'with', 'task', 'tasks', 'add', 'run', 'start', 'mark', 'move', 'as', 'is', 'of', 'on', 'in', 'my', 'me', 'it', 'done', 'review'])

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w))

function bestTask(query: string, tasks: Task[]): Task | undefined {
  const q = words(query)
  let best: Task | undefined
  let score = 0
  for (const t of tasks) {
    const title = t.title.toLowerCase()
    const sc = q.filter((w) => title.includes(w)).length
    if (sc > score) {
      score = sc
      best = t
    }
  }
  return best
}

export function findProject(text: string, projects: Project[]): Project | undefined {
  const lower = text.toLowerCase()
  const exact = projects.find((p) => lower.includes(p.name.toLowerCase()))
  if (exact) return exact
  return projects.find((p) => p.name.toLowerCase().split(/\s+/).some((w) => w.length >= 4 && new RegExp(`\\b${w}\\b`).test(lower)))
}

function parseDue(lower: string): string | undefined {
  if (/\b(due )?today\b/.test(lower)) return todayISO(0)
  if (/\b(due )?tomorrow\b/.test(lower)) return todayISO(1)
  if (/\bnext week\b/.test(lower)) return todayISO(7)
  const inDays = lower.match(/\bin (\d+) days?\b/)
  if (inDays) return todayISO(Number(inDays[1]))
  const wd = lower.match(/\b(?:due|by|on)\s+(?:this\s+|next\s+)?(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/)
  if (wd) return nextWeekday(wd[1])
  const md = lower.match(/\b(?:due|by|on)\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/)
  if (md) {
    const month = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(md[1])
    const d = new Date()
    let y = d.getFullYear()
    if (month < d.getMonth()) y++
    return `${y}-${String(month + 1).padStart(2, '0')}-${md[2].padStart(2, '0')}`
  }
  return undefined
}

const META = /^(due\b|by\b|for claude|claude\b|with claude|high|urgent|low|asap|important|and run|run it|start it|assigned?)/

function extractTitle(text: string, project?: Project): string {
  let t = text.trim()
  const colon = t.indexOf(':')
  if (colon >= 0) t = t.slice(colon + 1)
  else {
    t = t.replace(/^(please\s+)?(add|create|new|make|remind me to|todo)\s+(a\s+)?(new\s+)?(task\s+)?/i, '')
    if (project) t = t.replace(new RegExp(`\\b(to|in|for|on)\\s+(the\\s+)?${project.name}(\\s+project)?\\b`, 'i'), '')
    t = t.replace(/^(to|:)\s+/i, '')
  }
  const parts = t.split(/,|;|\s+-\s+/).map((p) => p.trim()).filter(Boolean)
  const kept = parts.filter((p, i) => i === 0 || !META.test(p.toLowerCase()))
  let title = (kept[0] ?? '').replace(/\s+(due|by)\s+.*$/i, '').replace(/\s+for claude.*$/i, '').trim()
  title = title.replace(/[.!]+$/, '')
  return title ? title[0].toUpperCase() + title.slice(1) : ''
}

export function parseCommand(input: string, ctx: Ctx): Parsed {
  const text = input.trim()
  const lower = text.toLowerCase()
  if (!text) return { kind: 'unknown' }

  // Navigation
  const open = lower.match(/^(open|show|go to|view)\s+(.*)$/)
  if (open && !/\btask\b/.test(lower)) {
    if (/\b(notes?|sync|notebooks?)\b/.test(open[2])) return { kind: 'open', target: { name: 'sync' } }
    if (/\b(due|deadlines?|upcoming)\b/.test(open[2])) return { kind: 'open', target: { name: 'due' } }
    if (/\bhome\b/.test(open[2])) return { kind: 'open', target: { name: 'home' } }
    if (/\bgeneral\b/.test(open[2])) return { kind: 'open', target: { name: 'general' } }
    const p = findProject(open[2], ctx.projects)
    if (p) return { kind: 'open', target: { name: 'project', projectId: p.id } }
  }

  // Weekly sync notes: "sync: acme wants SSO", "weekly notes: …"
  const sync = text.match(/^(?:sync|weekly sync|weekly notes|sync notes|weekly sync notes|note|notes|take a note|jot|log)\s*[:,-]\s*(.+)$/i)
  if (sync) return { kind: 'sync', text: sync[1].trim() }

  // Talk to Claude about something that is not part of a project
  const chat = text.match(/^(?:talk|chat|speak)\s+(?:to|with)\s+claude\s*(?:about|on|:)?\s*(.*)$|^ask\s+claude\s*(?:about|:)?\s*(.*)$/i)
  if (chat) {
    const rest = (chat[1] ?? chat[2] ?? '').trim().replace(/[.?!]+$/, '')
    return { kind: 'chat', title: rest ? rest[0].toUpperCase() + rest.slice(1) : '' }
  }

  // Move / mark done
  const statusWord = lower.match(/\b(?:as|to)?\s*(done|finished|complete|in review|review|in progress|pending)\s*$/)
  if (/^(mark|move|set|finish|complete|close)\b/.test(lower) || (/\bis (done|finished)\b/.test(lower))) {
    const raw = statusWord?.[1] ?? (/\bis (done|finished)\b/.test(lower) || /^(finish|complete|close)\b/.test(lower) ? 'done' : 'done')
    const status: Status = /review/.test(raw) ? 'review' : /progress/.test(raw) ? 'in_progress' : /pending/.test(raw) ? 'pending' : 'done'
    const query = text.replace(/^(mark|move|set|finish|complete|close)\s+/i, '').replace(/\b(as|to)?\s*(done|finished|complete|in review|review|in progress|pending)\s*$/i, '').replace(/\bis (done|finished)\b/i, '')
    return { kind: 'move', taskId: bestTask(query, ctx.tasks.filter((t) => t.status !== status))?.id, status, query: query.trim() }
  }

  // Run with Claude
  if (/^(run|start|kick off|work on|have claude|let claude|ask claude to (do|work on))\b/.test(lower)) {
    const query = text.replace(/^(run|start|kick off|work on|have claude|let claude|ask claude to (do|work on))\s*/i, '').replace(/\bwith claude\b/i, '')
    const pending = ctx.tasks.filter((t) => t.status === 'pending')
    return { kind: 'run', taskId: bestTask(query, pending)?.id, query: query.trim() }
  }

  // Add task (default for anything that reads like a to-do)
  if (/^(add|create|new|make|remind me|todo)\b/.test(lower) || text.includes(':')) {
    const project = findProject(text.split(':')[0], ctx.projects) ?? findProject(text, ctx.projects)
    const owner: Owner = /\b(for claude|claude does it|with claude|claude should|let claude|assign(ed)? to claude|claude can)\b/.test(lower) ? 'claude' : 'you'
    const priority: Priority | undefined = /\b(urgent|high priority|asap|important)\b/.test(lower) ? 'high' : /\blow priority\b/.test(lower) ? 'low' : undefined
    const run = owner === 'claude' && /\b(and run|run it|start it|right away|now)\b/.test(lower)
    return { kind: 'addTask', title: extractTitle(text, project), projectId: project?.id, due: parseDue(lower), owner, priority, run }
  }

  return { kind: 'unknown' }
}
