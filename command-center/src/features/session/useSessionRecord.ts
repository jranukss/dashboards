import type { ClaudeSession } from '../../../shared/model.ts'
import { useLoaded, useSession } from '../../data/cache.ts'

export type SessionRecord = { status: 'loading' | 'missing' } | { status: 'ready'; session: ClaudeSession }

/**
 * The stored record of a session (title, owner, folder, mode, model), read from the client cache: a rename, a state change or a delete
 * on the server shows without a fetch (T16.18). An id the cache does not know once it has loaded is `missing`. This hook is the one
 * place the page reads the record.
 */
export function useSessionRecord(sessionId: string): SessionRecord {
  const session = useSession(sessionId)
  const loaded = useLoaded()
  if (session) return { status: 'ready', session }
  return { status: loaded ? 'missing' : 'loading' }
}
