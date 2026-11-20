/**
 * One owner per Claude session id (architecture §5.3): chat, terminal and adopted background runs all take this lock
 * before they start a process, so two processes never write one transcript.
 */

export type LockOwner = 'chat' | 'terminal' | 'run'

/** How each owner reads in "This session is already open in the ‹view›". */
const VIEW: Record<LockOwner, string> = { chat: 'chat', terminal: 'terminal', run: 'background run' }

export type AcquireResult = { ok: true } | { ok: false; owner: LockOwner; reason: string }

export interface SessionLock {
  /** Takes the session for `owner`; the same owner taking it again is fine. Another owner is refused with the reason. */
  acquire(claudeSessionId: string, owner: LockOwner): AcquireResult
  /** Gives the session up. Only its holder can: a release by another owner changes nothing. */
  release(claudeSessionId: string, owner: LockOwner): void
  holder(claudeSessionId: string): LockOwner | undefined
}

export function createSessionLock(): SessionLock {
  const held = new Map<string, LockOwner>()
  return {
    acquire(claudeSessionId, owner) {
      const current = held.get(claudeSessionId)
      if (current && current !== owner) return { ok: false, owner: current, reason: `This session is already open in the ${VIEW[current]}` }
      held.set(claudeSessionId, owner)
      return { ok: true }
    },
    release(claudeSessionId, owner) {
      if (held.get(claudeSessionId) === owner) held.delete(claudeSessionId)
    },
    holder: (claudeSessionId) => held.get(claudeSessionId),
  }
}
