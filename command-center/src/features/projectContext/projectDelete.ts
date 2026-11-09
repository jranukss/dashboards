import type { NavigateFunction } from 'react-router'
import type { Project } from '../../../shared/model.ts'
import { send } from '../../data/commands.ts'
import type { CommandReply } from '../../data/api.ts'
import { focusPageWhenLost } from '../archive/focusPageWhenLost.ts'
import { toast } from '../toasts/useToast.ts'

/**
 * Deletes the project and its tasks from Command Center (flows/delete-project.md); the folder on disk is never touched.
 * On success Home opens and the toast offers Undo with no timer (Q-047). Undo puts the project and every task back and opens
 * its board; a toast that goes away unused makes the delete final, which remembers the folder so it is not imported again
 * (R-PROJ-3). The caller shows a refusal.
 */
export async function deleteProject(project: Project, navigate: NavigateFunction): Promise<CommandReply> {
  const reply = await send({ type: 'project.delete', payload: { id: project.id }, expect: { rev: project.rev } })
  if (reply.kind !== 'ok') return reply
  navigate('/')
  focusPageWhenLost()
  const pendingId = reply.result.pendingDeleteId
  const [failed] = reply.result.stopFailures ?? []
  if (pendingId) {
    toast({
      tone: failed === undefined ? 'success' : 'warning',
      text: failed === undefined ? `Deleted ${project.name}` : `Deleted ${project.name}, but couldn't stop a Claude run: ${failed}`,
      action: {
        label: 'Undo',
        run: async () => {
          const undone = await send({ type: 'project.undoDelete', payload: { id: pendingId } })
          if (undone.kind === 'ok') navigate(`/projects/${project.id}`)
          return undone
        },
      },
      onDismiss: () => void send({ type: 'pendingDelete.finalize', payload: { id: pendingId } }),
    })
  }
  return reply
}
