/**
 * The page's one toast queue (ADR-010) and the calls that feed it. The state lives in the module, so
 * `toast()` works from anywhere (a command's handler, the conflict listener) and `ToastRegion` reads it.
 */
import { useSyncExternalStore } from 'react'
import { initialQueue, questionCount as questionCountAction, reduce, shown } from './queue.ts'
import type { QueueAction, QueueState, Questions, ToastItem, ToastSpec } from './queue.ts'

export const UNDO_REFUSED = "Couldn't undo: this was already deleted for good."
export const NEWER_DATA = 'Loaded newer data saved in another tab'

let state: QueueState = initialQueue
const listeners = new Set<() => void>()

function dispatch(action: QueueAction) {
  const next = reduce(state, action)
  if (next === state) return
  const before = state.current
  state = next
  listeners.forEach((listener) => listener())
  // Using the toast's action is not a dismissal: the action takes over (an Undo puts the record back, so there is nothing left to finalize).
  if (action.type !== 'action' && before?.onDismiss && state.current?.id !== before.id) before.onDismiss()
}

export const toastStore = {
  getState: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  /** Empties the queue. For tests. */
  reset() {
    state = initialQueue
    listeners.forEach((listener) => listener())
  },
}

/** Shows a toast now, in place of the one showing. */
export function toast(spec: ToastSpec) {
  dispatch({ type: 'show', spec })
}

export const closeToast = (id?: number) => dispatch({ type: 'close', id })

/** Tells the queue how many tasks are waiting for an answer; the caller counts them (T07.10). 0 clears the question toast. */
export const questionCount = (questions: Questions) => dispatch(questionCountAction(questions))

/**
 * Uses a toast's action: closes the toast, runs the action once, and explains an Undo the server refused
 * (409 after the delete was finalized, or 400) instead of failing silently.
 */
export function activate(item: ToastItem) {
  const { action } = item
  if (!action) return
  dispatch({ type: 'action', id: item.id })
  const result = action.run()
  if (action.label !== 'Undo' || !result) return
  void result.then((reply) => {
    if (reply && (reply.kind === 'conflict' || reply.kind === 'refused')) toast({ tone: 'info', text: UNDO_REFUSED })
  })
}

export function useToast() {
  return { toast, close: closeToast, questionCount }
}

/** The toast on screen, or null. */
export function useShownToast(): ToastItem | null {
  const current = useSyncExternalStore(toastStore.subscribe, toastStore.getState)
  return shown(current)
}
