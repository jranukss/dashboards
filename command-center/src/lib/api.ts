/**
 * Client for the local API in server/api.ts. When it is not there (the single-file build), the app
 * falls back to localStorage and the simulated Claude.
 */

export interface SessionInfo {
  id: string
  state: 'starting' | 'running' | 'idle' | 'finished' | 'error' | 'unknown'
  activity?: string
  lastActivityAt?: number
  lastText?: string
  turns?: number
  transcriptKb?: number
  error?: string
}

async function call<T>(method: string, url: string, data?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: data ? { 'content-type': 'application/json' } : undefined, body: data ? JSON.stringify(data) : undefined })
  if (res.status === 204) return undefined as T
  const json = await res.json().catch(() => ({}))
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
  load: <T>() => call<T | undefined>('GET', '/api/data'),
  save: (data: unknown) => call<void>('PUT', '/api/data', data),
  chat: (sessionId: string, text: string, resume: boolean) => call<{ text: string; isError: boolean }>('POST', '/api/chat', { sessionId, text, resume }),
  run: (sessionId: string, folder: string | undefined, prompt: string, mode: 'background' | 'terminal') => call<void>('POST', '/api/run', { sessionId, folder, prompt, mode }),
  reply: (sessionId: string, folder: string | undefined, text: string) => call<void>('POST', '/api/reply', { sessionId, folder, text }),
  sessions: (ids: string[]) => call<SessionInfo[]>('GET', `/api/sessions?ids=${ids.map(encodeURIComponent).join(',')}`),
}
