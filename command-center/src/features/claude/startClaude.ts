/**
 * Start in Claude and Try again, as the card, the drawer, Add task and the command bar all press them (product/v2/flows/start-in-claude.md).
 * A start makes a session the app runs (`POST /api/sessions`) and opens its page; the tasks being started and the reasons a start failed
 * live in the module. A failure shows in exactly one place and only that place is a live region (BUG-068): the More options dialog,
 * the line under the drawer's banner, or one toast when neither is on screen.
 */
import { useSyncExternalStore } from 'react'
import type { ClaudeSession, Project, Task } from '../../../shared/model.ts'
import { taskPrompt } from '../../../shared/prompt.ts'
import { retryInClaude, stopRun } from '../../data/api.ts'
import type { ClaudeCall } from '../../data/api.ts'
import { cache } from '../../data/cache.ts'
import { createSession, interruptSession } from '../../data/sessions.ts'
import { toast } from '../toasts/useToast.ts'
import { appSessionOf } from './respondClaude.ts'

export const OPENING_TOAST = 'Opening Claude desktop with this task. Press send there.'
export const CUT_NOTE = 'Cut to fit Claude desktop. The full details stay on the task.'
export const TASK_GONE = 'That task is not here any more.'
/** C-START-20: what the server's "Claude Code was not found at <path>" reads as. */
export const CLI_MISSING = "Claude Code wasn't found. See Settings → Machine."

/** Where a start was pressed, which is where its failure shows: the More options dialog, the drawer's banner, or a toast. */
export type StartSurface = 'dialog' | 'drawer' | 'toast'

interface StartFailure {
  reason: string
  surface: Exclude<StartSurface, 'toast'>
}

interface StartState {
  /** Tasks whose link is being opened now. */
  starting: ReadonlySet<string>
  /** Why the last start of a task failed, as "‹project›'s folder isn't on this machine any more", and where it shows, until the next try. A toast keeps nothing. */
  errors: ReadonlyMap<string, StartFailure>
}

let state: StartState = { starting: new Set(), errors: new Map() }
const listeners = new Set<() => void>()

function update(change: (starting: Set<string>, errors: Map<string, StartFailure>) => void) {
  const starting = new Set(state.starting)
  const errors = new Map(state.errors)
  change(starting, errors)
  state = { starting, errors }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useStartState = (): StartState => useSyncExternalStore(subscribe, () => state)

/** Forgets every start in flight and every error. For tests. */
export function resetStartState() {
  state = { starting: new Set(), errors: new Map() }
  listeners.forEach((listener) => listener())
}

async function run<T extends { ok: boolean; error?: string; reason?: string }>(taskId: string, surface: StartSurface, call: (id: string) => Promise<T>): Promise<T | undefined> {
  if (state.starting.has(taskId)) return undefined
  update((starting, errors) => {
    starting.add(taskId)
    errors.delete(taskId)
  })
  const result = await call(taskId)
  update((starting, errors) => {
    starting.delete(taskId)
    if (!result.ok && surface !== 'toast') errors.set(taskId, { reason: result.reason ?? result.error ?? '', surface })
  })
  return result
}

function report(result: ClaudeCall | undefined, surface: StartSurface, started = OPENING_TOAST) {
  if (!result) return
  if (result.ok) toast({ tone: 'info', text: result.cut ? `${started} ${CUT_NOTE}` : started })
  else if (surface === 'toast') toast({ tone: 'warning', text: result.error })
}

/** What a failed start offers besides its reason: the folder is gone (C-START-19), or Claude Code was not found (C-START-20). */
export function remedyFor(reason: string): 'folder' | 'settings' | undefined {
  if (/folder/i.test(reason)) return 'folder'
  if (/claude code (was not|wasn't) found/i.test(reason)) return 'settings'
  return undefined
}

/** Where a remedy goes: the project's Context tab (Change folder), or Settings at Machine. */
export const remedyPath = (remedy: 'folder' | 'settings', projectId: string | undefined) => (remedy === 'folder' ? `/projects/${encodeURIComponent(projectId ?? '')}/context` : '/settings#machine')
export const REMEDY_LABEL = { folder: 'Change folder', settings: 'Settings' } as const

/** The mode a project's sessions start in: Accept edits, or Auto when the project turned it on (C-SET-6). */
export const projectMode = (project: Pick<Project, 'allowCommands'> | undefined): ClaudeSession['permissionMode'] => (project?.allowCommands ? 'auto' : 'acceptEdits')

export interface StartOptions {
  /** The first message when More options edited it; the title, a blank line and the details otherwise. Sent whole. */
  prompt?: string
  permissionMode?: ClaudeSession['permissionMode']
  /** Absent: Claude Code's default model. */
  model?: string
  /** Chat opens the session's page; Don't open starts it and says so on a toast. */
  opensIn?: 'chat' | 'none'
  surface?: StartSurface
  navigate: (to: string, options?: { state?: unknown }) => void
}

/**
 * Starts a Claude session for the task (`POST /api/sessions`), settles its record into the cache and opens `/sessions/:id` with focus in the
 * composer, or toasts C-START-18 with Open for Don't open. A second press while the first is on its way does nothing. Resolves to
 * whether it started; a failure shows where `surface` says (a toast by default) and leaves the task as it was.
 */
export async function startClaude(taskId: string, { prompt, permissionMode, model, opensIn = 'chat', surface = 'toast', navigate }: StartOptions): Promise<boolean> {
  const task = cache.task(taskId)
  if (!task) {
    toast({ tone: 'warning', text: TASK_GONE })
    return false
  }
  const project = task.projectId === undefined ? undefined : cache.project(task.projectId)
  const result = await run(taskId, surface, async (id) => {
    const made = await createSession({ owner: { kind: 'task', taskId: id }, prompt: prompt ?? taskPrompt(task), permissionMode: permissionMode ?? projectMode(project), ...(model && { model }), view: 'chat' })
    // The path of the missing binary is no use to Juan: C-START-20 says where to look.
    return made.ok || remedyFor(made.reason ?? made.error) !== 'settings' ? made : { ...made, error: `Couldn't start Claude: ${CLI_MISSING}`, reason: CLI_MISSING }
  })
  if (!result) return false
  if (!result.ok) {
    if (surface === 'toast') {
      const remedy = remedyFor(result.reason ?? result.error)
      toast({ tone: 'warning', text: result.error, ...(remedy && { action: { label: REMEDY_LABEL[remedy], run: () => navigate(remedyPath(remedy, task.projectId)) } }) })
    }
    return false
  }
  // The record goes into the cache before the page opens, so it never reads "not here" while the change event is on its way (CR16.18-02).
  cache.settleSession(result.session)
  const open = () => navigate(`/sessions/${encodeURIComponent(result.sessionId)}`, { state: { focus: 'composer' } })
  if (opensIn === 'none') toast({ tone: 'info', text: `Claude started on “${task.title}”.`, action: { label: 'Open', run: open } })
  else open()
  return true
}

/**
 * Stop on a task Claude is working on. A session the app runs is interrupted like on its page, and the server moves the task to Waiting for you
 * (T18.01); a v1 run that is still alive is ended. A failure is a toast; the task stays as it was.
 */
export async function stopClaude(task: Task): Promise<boolean> {
  const app = appSessionOf(task)
  const result = app ? await interruptSession(app) : await stopRun(task.id)
  if (!result.ok) toast({ tone: 'warning', text: result.error })
  return result.ok
}

/** Opens the same link again (Try again). */
export async function retryClaude(taskId: string, surface: StartSurface = 'toast'): Promise<boolean> {
  const result = await run(taskId, surface, retryInClaude)
  report(result, surface)
  return result?.ok === true
}
