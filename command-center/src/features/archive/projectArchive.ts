import type { NavigateFunction } from 'react-router'
import type { Project } from '../../../shared/model.ts'
import { cache } from '../../data/cache.ts'
import { send } from '../../data/commands.ts'
import type { CommandReply } from '../../data/api.ts'
import { toast } from '../toasts/useToast.ts'
import { focusPageWhenLost } from './focusPageWhenLost.ts'

/**
 * Archives the project (flows/archive-and-unarchive.md): on success Home opens and the toast offers Undo, which has no
 * timer and also answers Ctrl+Z. Undo clears `closedAt` again and opens the board. The caller shows a refusal.
 */
export async function archiveProject(project: Project, navigate: NavigateFunction): Promise<CommandReply> {
  const reply = await send({ type: 'project.archive', payload: { id: project.id }, expect: { rev: project.rev } })
  if (reply.kind !== 'ok') return reply
  navigate('/')
  focusPageWhenLost()
  const [failed] = reply.result.stopFailures ?? []
  toast({
    tone: failed === undefined ? 'success' : 'warning',
    text: failed === undefined ? `Archived ${project.name}` : `Archived ${project.name}, but couldn't stop a Claude run: ${failed}`,
    action: {
      label: 'Undo',
      run: async () => {
        const current = cache.project(project.id)
        if (!current) return
        const undone = await send({ type: 'project.unarchive', payload: { id: project.id }, expect: { rev: current.rev } })
        if (undone.kind === 'ok') navigate(`/projects/${project.id}`)
        return undone
      },
    },
  })
  return reply
}

/** Unarchives with no confirmation: the live board opens and a toast says so. */
export async function unarchiveProject(project: Project, navigate: NavigateFunction): Promise<CommandReply> {
  const reply = await send({ type: 'project.unarchive', payload: { id: project.id }, expect: { rev: project.rev } })
  if (reply.kind === 'ok') {
    navigate(`/projects/${project.id}`)
    focusPageWhenLost()
    toast({ tone: 'success', text: `Unarchived ${project.name}` })
  }
  return reply
}
