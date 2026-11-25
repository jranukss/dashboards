import type { ClaudeSession } from '../../../shared/model.ts'
import { send } from '../../data/commands.ts'
import { deleteSession } from '../../data/sessions.ts'
import { toast } from '../toasts/useToast.ts'

/**
 * Deletes a project or general session (T16.13, Q-061 A assumed): the server stops it first if it runs and keeps the record for the Undo window,
 * then the toast "Deleted ‹title›" offers Undo and finalizes the delete when it closes. Claude's own conversation file is never touched.
 * Resolves true once the session is gone (the page leaves it), false with a toast saying why when it is still there.
 */
export async function deleteSessionWithUndo(session: Pick<ClaudeSession, 'id' | 'title'>): Promise<boolean> {
  const deleted = await deleteSession(session.id)
  if (!deleted.ok) {
    toast({ tone: 'warning', text: `Couldn't delete ${session.title}: ${deleted.error}` })
    return false
  }
  const pending = deleted.pendingDeleteId
  toast({
    tone: 'success',
    text: `Deleted ${session.title}`,
    action: { label: 'Undo', run: () => send({ type: 'session.undoDelete', payload: { id: pending } }) },
    onDismiss: () => void send({ type: 'pendingDelete.finalize', payload: { id: pending } }),
  })
  return true
}
