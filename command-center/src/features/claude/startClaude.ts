/**
 * Start in Claude and Try again, as the card, the drawer and Add task all press them (flows/start-task-with-claude.md). The
 * tasks being opened and the reasons a start failed live in the module, so a card and the drawer of the same task agree.
 */
import { useSyncExternalStore } from 'react'
import { retryInClaude, startInClaude } from '../../data/api.ts'
import type { ClaudeCall } from '../../data/api.ts'
import { toast } from '../toasts/useToast.ts'

export const OPENING_TOAST = 'Opening Claude desktop with this task. Press send there.'
export const CUT_NOTE = 'Cut to 14,000 characters to fit Claude desktop. The full details stay on the task.'

interface StartState {
  /** Tasks whose link is being opened now. */
  starting: ReadonlySet<string>
  /** Why the last start of a task failed, as "‹project›'s folder isn't on this machine any more": shown on its card and in its drawer until the next try. */
  errors: ReadonlyMap<string, string>
}

let state: StartState = { starting: new Set(), errors: new Map() }
const listeners = new Set<() => void>()

function update(change: (starting: Set<string>, errors: Map<string, string>) => void) {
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

async function run(taskId: string, call: (id: string) => Promise<ClaudeCall>): Promise<ClaudeCall | undefined> {
  if (state.starting.has(taskId)) return undefined
  update((starting, errors) => {
    starting.add(taskId)
    errors.delete(taskId)
  })
  const result = await call(taskId)
  update((starting, errors) => {
    starting.delete(taskId)
    if (!result.ok) errors.set(taskId, result.reason ?? result.error)
  })
  return result
}

function report(result: ClaudeCall | undefined) {
  if (!result) return
  if (result.ok) toast({ tone: 'info', text: result.cut ? `${OPENING_TOAST} ${CUT_NOTE}` : OPENING_TOAST })
  else toast({ tone: 'warning', text: result.error })
}

/** Opens the task in Claude desktop. Resolves to whether the link was opened; a failure is a toast and the task's error line. */
export async function startClaude(taskId: string): Promise<boolean> {
  const result = await run(taskId, startInClaude)
  report(result)
  return result?.ok === true
}

/** Opens the same link again (Try again). */
export async function retryClaude(taskId: string): Promise<boolean> {
  const result = await run(taskId, retryInClaude)
  report(result)
  return result?.ok === true
}
