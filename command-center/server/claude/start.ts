/**
 * Starting a task in the Claude desktop app (R-CL-1 to R-CL-6, R-OS-24, flows/start-task-with-claude.md). The prompt is
 * the title and details; the link opens the app in the project's folder, and the task goes to the top of In progress
 * with a pending launch, which the follower links to the session Juan starts there (R-CL-11). Nothing is saved
 * unless the link was opened, so a failure leaves the task as it was.
 */
import type { Project, Task } from '../../shared/model.ts'
import { topOf } from '../../shared/order.ts'
import { hasSession } from '../../shared/runs.ts'
import { taskPrompt } from '../../shared/prompt.ts'
import { STATUS_LABEL } from '../../shared/status.ts'
import { resolveFolder } from '../host/folders.ts'
import type { FolderReason } from '../host/folders.ts'
import { open } from '../host/opener.ts'
import { hostEnv } from '../host/paths.ts'
import type { HostEnv } from '../host/paths.ts'
import type { Store } from '../store/store.ts'
import { handlerRegistered, newSessionUrl } from './deeplinks.ts'

/** A refusal: `error` is written for Juan; `reason` is the part after "Couldn't start Claude: " when there is one. */
export type Refusal = { ok: false; status: 400 | 404 | 409 | 422 | 500; error: string; reason?: string; code?: 'taken' }
export type StartResult = { ok: true; cut: boolean } | Refusal

export interface Starter {
  /** Opens the link for a task with no conversation and moves it to In progress. `prompt` replaces the title and details. */
  start(taskId: string, prompt?: unknown): Promise<StartResult>
  /** Opens the link again for a launch that is still pending (Try again). */
  retry(taskId: string): Promise<StartResult>
}

export interface StarterOptions {
  store: Store
  host?: HostEnv
  now?: () => number
  /** Whether a `claude:` handler is registered; tests replace it. */
  handler?: (host: HostEnv) => Promise<boolean>
}

export const NOT_HERE: Refusal = { ok: false, status: 404, error: 'That task is not here any more.' }
export const MISSING_REASON: Record<FolderReason, (project: string) => string> = {
  missing: (project) => `${project}'s folder isn't on this machine any more`,
  'not-folder': (project) => `${project}'s folder isn't on this machine any more`,
  'not-absolute': (project) => `${project}'s folder isn't on this machine any more`,
  'cant-enter': (project) => `${project}'s folder can't be opened`,
}

export const refused = (reason: string): Refusal => ({ ok: false, status: 422, error: `Couldn't start Claude: ${reason}`, reason })

/** A launch that has not found its session yet. */
const isPendingLaunch = (task: Task) => task.session?.kind === 'desktop' && !!task.session.launch && !task.session.cliSessionId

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

export function createStarter({ store, host = hostEnv(), now = Date.now, handler = handlerRegistered }: StarterOptions): Starter {
  /** Tasks being started now: a second press while the link is opening must not open a second one. */
  const busy = new Set<string>()

  /** Folder, handler and opener checks shared by start and retry; the opened link, or why not. */
  async function launch(project: Project, folder: string, prompt: string): Promise<({ ok: true } & ReturnType<typeof newSessionUrl> & { folder: string }) | StartResult> {
    const resolved = await resolveFolder(folder)
    if (!resolved.ok) return refused(MISSING_REASON[resolved.reason](project.name))
    if (!(await handler(host))) return refused("Claude desktop isn't installed on this machine")
    const link = newSessionUrl(prompt, resolved.path)
    const opened = await open(link.url, { host })
    if (!opened.ok) return refused(opened.reason.replace(/^Couldn't open it: /, ''))
    return { ok: true, ...link, folder: resolved.path }
  }

  async function guarded(taskId: string, run: () => Promise<StartResult>): Promise<StartResult> {
    if (busy.has(taskId)) return { ok: false, status: 409, error: 'Claude is already being started for this task.' }
    busy.add(taskId)
    try {
      return await run()
    } finally {
      busy.delete(taskId)
    }
  }

  const projectOf = (task: Task) => store.get().projects.find((p) => p.id === task.projectId)

  return {
    start: (taskId, prompt) =>
      guarded(taskId, async () => {
        const ready = await startable(store, taskId, prompt)
        if (!ready.ok) return ready
        const { project, prompt: text } = ready
        const link = await launch(project, project.folder, text)
        if (!('url' in link)) return link
        const at = now()
        const saved = store.apply((draft) => {
          const current = draft.tasks.find((t) => t.id === taskId)
          if (!current || hasSession(current) || current.chat) return false
          current.order = topOf(draft.tasks.filter((t) => t.projectId === current.projectId && t.status === 'progress' && t !== current).map((t) => t.order))
          if (current.status !== 'progress') {
            current.status = 'progress'
            current.history.push({ at, status: 'progress', text: `Moved to ${STATUS_LABEL.progress}` })
          }
          delete current.doneAt
          current.session = { kind: 'desktop', folder: link.folder, prompt: link.prompt, startedAt: at, launch: { at } }
          current.updatedAt = at
          return true
        })
        return saved ? { ok: true, cut: link.cut } : NOT_HERE
      }),

    retry: (taskId) =>
      guarded(taskId, async () => {
        const task = store.get().tasks.find((t) => t.id === taskId)
        if (!task) return NOT_HERE
        const project = projectOf(task)
        if (!project || !task.session || !isPendingLaunch(task)) return { ok: false, status: 409, error: 'There is no pending launch to try again.' }
        const link = await launch(project, task.session.folder, task.session.prompt)
        return 'url' in link ? { ok: true, cut: false } : link
      }),
  }
}
