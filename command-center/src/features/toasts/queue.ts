/**
 * The toast queue (ADR-010, product/components/molecules/Toast.md): a pure reducer, so every rule is testable
 * without a browser. One toast shows at a time. `current` is an ordinary toast (it replaces the one showing);
 * the question toast is kept apart and shows only while `current` is empty, so it steps aside for any toast
 * and never pushes an Undo off the screen (Q-046, Q-050).
 */
import type { CommandReply } from '../../data/api.ts'

export type Tone = 'success' | 'info' | 'warning'

export interface ToastAction {
  label: string
  /** Runs once. An Undo may return the server's reply, so a refusal can be explained (T04.02 AC 7). */
  run: () => void | Promise<CommandReply | void>
}

export interface ToastSpec {
  tone: Tone
  text: string
  action?: ToastAction
  /** No timer even without an action. */
  persistent?: boolean
  /** Runs once when the toast goes away unused: closed, replaced by another toast, or timed out. Not when its action was used. */
  onDismiss?: () => void
}

export interface ToastItem extends ToastSpec {
  id: number
  /** The question toast: not replaced by a toast with an action, and back after one closes. */
  question?: true
}

/** The unanswered questions, counted by the caller from the store (T07.10). */
export interface Questions {
  count: number
  /** The project's name, used when the count is 1. */
  project?: string
  /** The title of the one session waiting, used with `project` (C-TOAST-2). */
  session?: string
  /** The title of a general task or conversation, used when the count is 1 and it has no project (C-TOAST-3). */
  title?: string
  /** Some of the questions come from a session that is not a task: a count says places, not tasks (C-TOAST-4). */
  places?: true
  respond: () => void
  /** When the newest question was asked (T07.10). A different value than the last one is a new question, even when the count did not grow. */
  askedAt?: number
}

export interface QueueState {
  current: ToastItem | null
  questions: Questions | null
  /** Juan closed the question toast: it stays away until a new question arrives. */
  questionsClosed: boolean
  /** The `askedAt` of the newest question the queue was told about. */
  lastAskedAt?: number
  nextId: number
}

export type QueueAction =
  | { type: 'show'; spec: ToastSpec }
  | { type: 'close'; id?: number }
  | { type: 'action'; id: number }
  | { type: 'questionCount'; questions: Questions }

export const AUTO_CLOSE_MS = 5000

/** The id of the question toast; ordinary toasts count up from 1. */
export const QUESTION_ID = 0

export const initialQueue: QueueState = { current: null, questions: null, questionsClosed: false, nextId: 1 }

/** A count of 0 clears the question toast. */
export const questionCount = (questions: Questions): QueueAction => ({ type: 'questionCount', questions })

export function questionText({ count, project, session, title, places }: Questions): string {
  if (count !== 1) return `Claude needs answers in ${count} ${places ? 'places' : 'tasks'}`
  if (project) return session ? `Claude needs an answer in ${project} · ${session}` : `Claude needs an answer in ${project}`
  return title ? `Claude needs an answer in “${title}”` : 'Claude needs an answer'
}

/** The toast on screen: the current one, else the question toast, else none. */
export function shown(state: QueueState): ToastItem | null {
  if (state.current) return state.current
  const { questions } = state
  if (!questions || state.questionsClosed) return null
  return { id: QUESTION_ID, tone: 'warning', text: questionText(questions), action: { label: 'Respond', run: questions.respond }, persistent: true, question: true }
}

/** A toast with an action or marked persistent stays until closed, used or replaced; any other closes after 5 s. */
export const hasTimer = (toast: ToastItem): boolean => !toast.persistent && !toast.action

/** The Undo that Ctrl+Z runs: only while an Undo toast is showing. */
export function undoOf(state: QueueState): ToastItem | null {
  const toast = shown(state)
  return toast?.action?.label === 'Undo' ? toast : null
}

/** Closes what shows, if it is `id` (or `id` is not given). A closed question toast stays away until a new question. */
function closeShown(state: QueueState, id?: number): QueueState {
  const toast = shown(state)
  if (!toast || (id !== undefined && id !== toast.id)) return state
  return toast.question ? { ...state, questionsClosed: true } : { ...state, current: null }
}

export function reduce(state: QueueState, action: QueueAction): QueueState {
  switch (action.type) {
    case 'show':
      return { ...state, current: { ...action.spec, id: state.nextId }, nextId: state.nextId + 1 }
    // The action itself runs outside the reducer; here it only closes the toast (it runs once).
    case 'close':
    case 'action':
      return closeShown(state, action.id)
    case 'questionCount': {
      const { questions } = action
      if (questions.count <= 0) return { ...state, questions: null, questionsClosed: false, lastAskedAt: undefined }
      // A bigger count or a new `askedAt` is a new question; fewer means some were answered and the closed toast stays closed.
      const isNew = !state.questions || questions.count > state.questions.count || (questions.askedAt !== undefined && questions.askedAt !== state.lastAskedAt)
      return { ...state, questions, lastAskedAt: questions.askedAt ?? state.lastAskedAt, questionsClosed: isNew ? false : state.questionsClosed }
    }
  }
}
