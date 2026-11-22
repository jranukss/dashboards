/**
 * The earlier turns of a chat session as chat items (R-CL-33, architecture §5.4): v1's transcript lines, read from the
 * end a page at a time, turned into the same `ChatItem`s the live stream carries. An item's id is its line's place in
 * the transcript (`h:<i>`), which does not change while the file grows, so a page asked twice gives the same rows.
 */
import type { ChatItem } from '../../../shared/chat.ts'
import { pageOf, readLines } from '../messages.ts'
import type { Line } from '../messages.ts'

export interface HistoryPage {
  items: ChatItem[]
  /** Pass as `before` for the page that ends where this one starts; undefined when this page starts the conversation. */
  earlier?: number
}

function itemOf(line: Line): ChatItem {
  const base = { id: `h:${line.i}`, at: line.at }
  if (line.from === 'you') return { kind: 'you', ...base, text: line.text }
  if (line.from === 'claude') return { kind: 'claude', ...base, text: line.text }
  return { kind: 'activity', ...base, tool: line.tool ?? 'tool', text: line.text, done: true }
}

/** The page of up to 50 items that ends before `before` (the end of the transcript when it is not given). */
export async function readHistory(file: string, before?: number): Promise<HistoryPage> {
  const { lines, earlier } = pageOf(await readLines(file), before)
  return { items: lines.map(itemOf), ...(earlier !== undefined && { earlier }) }
}
