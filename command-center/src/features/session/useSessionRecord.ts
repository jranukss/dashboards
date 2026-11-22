import { useCallback, useEffect, useState } from 'react'
import type { ClaudeSession } from '../../../shared/model.ts'
import { fetchSession } from '../../data/sessions.ts'

export type SessionRecord = { status: 'loading' | 'missing' | 'failed' } | { status: 'ready'; session: ClaudeSession }

/**
 * The stored record of a session (title, owner, folder, mode, model), read on open and again when `refreshOn` changes (the stream's
 * live state) or `refresh()` is called (after a send). This hook is the one place the page reads the record: a later ticket (T16.18)
 * moves it to the client cache without touching the page. A failed read keeps the record the page already has.
 */
export function useSessionRecord(sessionId: string, refreshOn: unknown): SessionRecord & { refresh(): void } {
  const [record, setRecord] = useState<SessionRecord>({ status: 'loading' })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let current = true
    void fetchSession(sessionId).then((got) => {
      if (!current) return
      if (got.ok) setRecord({ status: 'ready', session: got.session })
      else if (got.status === 404) setRecord({ status: 'missing' })
      else setRecord((before) => (before.status === 'ready' ? before : { status: 'failed' }))
    })
    return () => {
      current = false
    }
  }, [sessionId, refreshOn, tick])
  const refresh = useCallback(() => setTick((n) => n + 1), [])
  return { ...record, refresh }
}
