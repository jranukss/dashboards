/**
 * Client for the local API in server/app.ts. When it is not there (the single-file build), the app
 * falls back to localStorage and the simulated Claude.
 */
import type { RunMode } from '../state/types'

export interface SessionInfo {
  id: string
  state: 'starting' | 'running' | 'idle' | 'finished' | 'error' | 'unknown'
  activity?: string
  lastActivityAt?: number
  lastText?: string
  turns?: number
  transcriptKb?: number
  error?: string
  /** Desktop app: the real session id, once its transcript was found. */
  linkedId?: string
}

export interface ClaudeProject {
  folder: string
  name: string
  sessions: number
  lastActivityAt: number
  isRepo: boolean
  branch?: string
  claudeMd?: string
}

/** The data changed since this tab loaded it (another tab, or an edit on disk). Carries the current version. */
export class StaleData<T> extends Error {
  data: T | null
  rev: string
  constructor(data: T | null, rev: string) {
    super('The data changed somewhere else')
    this.data = data
    this.rev = rev
  }
}

async function call<T>(method: string, url: string, data?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: data ? { 'content-type': 'application/json' } : undefined, body: data ? JSON.stringify(data) : undefined })
  if (res.status === 204) return undefined as T
  const json = await res.json().catch(() => ({}))
  if (res.status === 409 && 'rev' in json) throw new StaleData(json.data, json.rev)
  if (!res.ok) throw new Error(json.error ?? `${res.status} ${res.statusText}`)
  return json as T
}

export const api = {
  async available(): Promise<boolean> {
    try {
      return (await call<{ ok: boolean }>('GET', '/api/health')).ok
    } catch {
      return false
    }
  },
  load: <T>() => call<{ data: T | null; rev: string }>('GET', '/api/data'),
  /** Saves on top of `baseRev`; throws StaleData when the file changed since. Returns the new version. */
  save: (data: unknown, baseRev: string) => call<{ rev: string }>('PUT', '/api/data', { data, baseRev }).then((r) => r.rev),
  chat: (sessionId: string, text: string, resume: boolean) => call<{ text: string; isError: boolean }>('POST', '/api/chat', { sessionId, text, resume }),
  run: (sessionId: string, folder: string | undefined, prompt: string, mode: RunMode) => call<void>('POST', '/api/run', { sessionId, folder, prompt, mode }),
  reply: (sessionId: string, folder: string | undefined, text: string) => call<void>('POST', '/api/reply', { sessionId, folder, text }),
  /** Shows the session in the Claude desktop app: its own thread, or an imported copy of a CLI session. */
  open: (sessionId: string) => call<{ url: string; via: 'thread' | 'import' }>('POST', '/api/open', { sessionId }),
  /** Folders Claude Code has worked in on this machine, most recent first. */
  claudeProjects: () => call<ClaudeProject[]>('GET', '/api/claude-projects'),
  sessions: (list: { id: string; mode: RunMode; folder?: string; startedAt: number }[]) => call<SessionInfo[]>('POST', '/api/sessions', list),
}
