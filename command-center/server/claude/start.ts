/**
 * What every way of starting a task in Claude shares (R-CL-1, R-CL-2, flows/start-in-claude.md): which task and project a start is for and the prompt
 * Claude gets, and the refusals a start answers with (`error` written for Juan). The session itself is `POST /api/sessions`.
 */
import type { Project } from '../../shared/model.ts'
import { hasSession } from '../../shared/runs.ts'
import { taskPrompt } from '../../shared/prompt.ts'
import type { FolderReason } from '../host/folders.ts'
import type { Store } from '../store/store.ts'

/** A refusal: `error` is written for Juan; `reason` is the part after "Couldn't start Claude: " when there is one. */
export type Refusal = { ok: false; status: 400 | 404 | 409 | 422 | 500; error: string; reason?: string; code?: 'taken' | 'account-signed-out'; accountId?: string }

export const NOT_HERE: Refusal = { ok: false, status: 404, error: 'That task is not here any more.' }
export const MISSING_REASON: Record<FolderReason, (project: string) => string> = {
  missing: (project) => `${project}'s folder isn't on this machine any more`,
  'not-folder': (project) => `${project}'s folder isn't on this machine any more`,
  'not-absolute': (project) => `${project}'s folder isn't on this machine any more`,
  'cant-enter': (project) => `${project}'s folder can't be opened`,
}

export const refused = (reason: string): Refusal => ({ ok: false, status: 422, error: `Couldn't start Claude: ${reason}`, reason })

/** The task and project a start is for, and the prompt to give Claude; or why it cannot start. Shared by every way of starting a task. */
export function startable(store: Store, taskId: string, prompt?: unknown): { ok: true; project: Project; prompt: string } | Refusal {
  if (prompt !== undefined && (typeof prompt !== 'string' || !prompt.trim())) return { ok: false, status: 400, error: 'The prompt must be text.' }
  const task = store.get().tasks.find((t) => t.id === taskId)
  if (!task) return NOT_HERE
  const project = store.get().projects.find((p) => p.id === task.projectId)
  if (!project) return { ok: false, status: 409, error: 'Only a project task can be started in Claude.' }
  if (project.closedAt !== undefined) return { ok: false, status: 409, error: `${project.name} is archived. Unarchive it to start Claude.` }
  const conversation = store.get().sessions.some((s) => s.readOnly && s.owner.kind === 'task' && s.owner.taskId === taskId)
  if (hasSession(task) || task.chat || conversation) return { ok: false, status: 409, error: 'This task already has a Claude conversation.' }
  if (task.status === 'done') return { ok: false, status: 409, error: 'A task that is done cannot be started in Claude.' }
  return { ok: true, project, prompt: prompt ?? taskPrompt(task) }
}
