import type { ClaudeSession } from '../../../shared/model.ts'

/**
 * The receipt for the request a session was waiting on when the helper stopped or restarted: no helper is left to keep a `cancelled` item, so it is
 * drawn from the record (`stopped.request`). It goes with `stopped`, on Juan's next message. Other stops (an archive) have their own receipt.
 */
export function stoppedReceipt(session: ClaudeSession | undefined): { line: string; reason: 'helper-stop' | 'helper-restart' } | undefined {
  const stopped = session?.state === 'stopped' ? session.stopped : undefined
  if (!stopped?.request || (stopped.by !== 'helper-stop' && stopped.by !== 'helper-restart')) return undefined
  return { line: stopped.request, reason: stopped.by }
}
