/**
 * Start in Claude and Try again, as the card, the drawer and Add task all press them (flows/start-task-with-claude.md). The
 * tasks being opened and the reasons a start failed live in the module. A failure shows in exactly one place and only that place is a
 * live region (BUG-068): the More options dialog, the line under the drawer's banner, or one toast when neither is on screen.
 */
import { useSyncExternalStore } from 'react'
import { retryInClaude, startInClaude, stopRun } from '../../data/api.ts'
import type { ClaudeCall, StartOptions } from '../../data/api.ts'
import { toast } from '../toasts/useToast.ts'

export const OPENING_TOAST = 'Opening Claude desktop with this task. Press send there.'
export const BACKGROUND_TOAST = 'Started in the background.'
export const CUT_NOTE = 'Cut to fit Claude desktop. The full details stay on the task.'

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

async function run(taskId: string, surface: StartSurface, call: (id: string) => Promise<ClaudeCall>): Promise<ClaudeCall | undefined> {
  if (state.starting.has(taskId)) return undefined
  update((starting, errors) => {
    starting.add(taskId)
    errors.delete(taskId)
  })
  const result = await call(taskId)
  update((starting, errors) => {
    starting.delete(taskId)
    if (!result.ok && surface !== 'toast') errors.set(taskId, { reason: result.reason ?? result.error, surface })
  })
  return result
}

function report(result: ClaudeCall | undefined, surface: StartSurface, started = OPENING_TOAST) {
  if (!result) return
  if (result.ok) toast({ tone: 'info', text: result.cut ? `${started} ${CUT_NOTE}` : started })
  else if (surface === 'toast') toast({ tone: 'warning', text: result.error })
}

/**
 * Opens the task in Claude desktop, or runs it in the background when `options.mode` says so. Resolves to whether it started.
 * A failure shows where `surface` says (a toast by default). The More options dialog shows the cut note itself, so it asks for none here.
 */
export async function startClaude(taskId: string, options?: StartOptions & { surface?: StartSurface }): Promise<boolean> {
  const { surface = 'toast', ...start } = options ?? {}
  const result = await run(taskId, surface, (id) => startInClaude(id, start))
  const text = start.mode === 'background' ? BACKGROUND_TOAST : OPENING_TOAST
  report(result && surface === 'dialog' && result.ok ? { ...result, cut: false } : result, surface, text)
  return result?.ok === true
}

/** Ends the background run of a task. A failure is a toast; the task stays as it was. */
export async function stopClaude(taskId: string): Promise<boolean> {
  const result = await stopRun(taskId)
  if (!result.ok) toast({ tone: 'warning', text: result.error })
  return result.ok
}

/** Opens the same link again (Try again). */
export async function retryClaude(taskId: string, surface: StartSurface = 'toast'): Promise<boolean> {
  const result = await run(taskId, surface, retryInClaude)
  report(result, surface)
  return result?.ok === true
}
