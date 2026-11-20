/**
 * The one place that decides a session's status from Claude's files (R-CL-22, R-CL-23, ADR-005).
 * Pure: the follower reads the files and hands the facts in, so every rule is unit-tested.
 */
import type { Status } from '../../shared/model.ts'
import type { TranscriptInfo } from './transcript.ts'

/** Background runs end their final message with a line holding exactly this when they need Juan (R-CL-23). */
export const NEEDS_INPUT = '[NEEDS INPUT]'
/** What a desktop permission prompt asks (R-CL-22). */
export const APPROVE_STEP = 'Approve the step in Claude'
/** How long a desktop session can be quiet mid-step before it counts as a permission prompt. */
export const DESKTOP_STALL_MS = 45_000
/** Without the marker, a `?` this close to the end of Claude's last message means it asked something. */
const QUESTION_WINDOW = 300

export interface HookEvent {
  /** `hook_event_name`, e.g. "Notification" or "Stop". */
  event: string
  at: number
  /** The Notification hook's `notification_type`, e.g. "permission_prompt". */
  notificationType?: string
}

export interface StatusInput {
  transcript: TranscriptInfo
  /** A `claude -p` run started with the NEEDS INPUT system prompt. */
  background: boolean
  /** The latest hook event seen for this session, if any. */
  hook?: HookEvent
}

export interface DerivedStatus {
  status: Extract<Status, 'progress' | 'waiting' | 'review'>
  activity?: string
  /** Waiting only: Claude's whole question, marker stripped. */
  question?: string
  /** In review only: Claude's final message, marker stripped. */
  finalText?: string
}

export function deriveStatus({ transcript, background, hook }: StatusInput, now: number): DerivedStatus {
  const { endedTurn, lastText = '' } = transcript
  if (endedTurn) {
    const text = withoutMarker(lastText)
    return asksSomething(lastText, background) ? { status: 'waiting', activity: 'Waiting for your answer', question: text } : { status: 'review', activity: 'Finished', finalText: text }
  }
  // Assumes Claude writes nothing to the transcript after a permission Notification while the prompt is open; T12.02 verifies it.
  const prompted = hook?.event === 'Notification' && hook.notificationType === 'permission_prompt' && hook.at >= transcript.lastActivityAt
  // Hooks replace the guess: with any hook seen, a long quiet step is a long step, not a prompt.
  const stalled = transcript.desktop && !hook && now - transcript.lastActivityAt > DESKTOP_STALL_MS
  if (prompted || stalled) return { status: 'waiting', activity: 'Waiting for your answer', question: APPROVE_STEP }
  return { status: 'progress', activity: transcript.activity }
}

/** Background runs ask only with the marker on a line of its own; other sessions ask with a `?` near the end. */
export function asksSomething(text: string, background: boolean): boolean {
  if (background) return text.split('\n').some((line) => line.trim() === NEEDS_INPUT)
  // Code and links are not prose: `a ? b : c` or `?page=2` is not a question.
  const prose = withoutFences(text)
    .replace(/`[^`\n]*`/g, ' ')
    // A link ends on a non-punctuation character, so the "?" after "see https://x.y/z?" stays.
    .replace(/https?:\/\/\S*[^\s.,;:!?)\]'"]/g, ' ')
    .trimEnd()
  return /[?？]/.test(prose.slice(-QUESTION_WINDOW))
}

/** Drops fenced code blocks. A fence opens only at the start of a line (up to 3 spaces of indent); an unclosed one runs to the end. */
function withoutFences(text: string): string {
  let open: string | undefined
  const kept: string[] = []
  for (const line of text.split('\n')) {
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (!open) {
      if (fence) open = fence[0]
      else kept.push(line)
    } else if (fence?.[0] === open) open = undefined
  }
  return kept.join('\n')
}

function withoutMarker(text: string): string {
  return text.replaceAll(NEEDS_INPUT, '').trim()
}
