/**
 * What a Stop and switch leaves in the chat history (T17.07, BUG-117). The CLI writes its interrupt marker into the transcript
 * when the switch stops the turn, and the requests the switch cancelled have no transcript line at all. Command Center's own
 * record of the switch (`SwitchMark`) says which marker is not Juan's Stop and which requests to show as C-PERM-14 receipts.
 */
import type { ChatItem } from '../../../shared/chat.ts'
import type { SwitchMark } from '../../../shared/model.ts'

/** The CLI writes the marker a moment after the interrupt; the transcript and the mark share one machine's clock. */
export const MARKER_SLACK_MS = 2000
/** Marks kept per session. */
export const MARKS_KEPT = 20

export interface HistoryPageSpan {
  /** The page starts the conversation: its span begins at 0. */
  first: boolean
  /** The newest page: its span has no end. */
  latest: boolean
  /** The start time of the next newer page, for a page that is not the latest. */
  until?: number
}

const inWindow = (at: number, mark: SwitchMark) => at >= mark.at - MARKER_SLACK_MS && at <= mark.until + MARKER_SLACK_MS

/** `items` without the interrupt markers a switch caused, and with the requests it cancelled as receipts, sorted by time. */
export function applySwitchMarks(items: ChatItem[], marks: readonly SwitchMark[] | undefined, page: HistoryPageSpan): ChatItem[] {
  if (!marks || marks.length === 0) return items
  const kept = items.filter((item) => !(item.kind === 'result' && item.interrupted && marks.some((mark) => inWindow(item.at, mark))))
  const from = page.first ? 0 : (items[0]?.at ?? Infinity)
  const to = page.latest ? Infinity : (page.until ?? -Infinity)
  const receipts: ChatItem[] = marks.flatMap((mark) =>
    (mark.cancelled ?? []).flatMap((request, i): ChatItem[] =>
      request.at >= from && request.at < to
        ? [{ kind: 'cancelled', id: `sw:${mark.at}:${i}`, at: request.at, promptKind: request.promptKind, reason: 'switch', switchedTo: mark.to, line: request.line }]
        : [],
    ),
  )
  if (receipts.length === 0) return kept
  // Stable: a receipt goes after an item with the same time.
  const merged = [...kept]
  for (const receipt of receipts.sort((a, b) => a.at - b.at)) {
    const index = merged.findIndex((item) => item.at > receipt.at)
    merged.splice(index === -1 ? merged.length : index, 0, receipt)
  }
  return merged
}

/** `marks` plus `mark`, the newest last, keeping the last 20. */
export function withMark(marks: readonly SwitchMark[] | undefined, mark: SwitchMark): SwitchMark[] {
  return [...(marks ?? []), mark].slice(-MARKS_KEPT)
}
