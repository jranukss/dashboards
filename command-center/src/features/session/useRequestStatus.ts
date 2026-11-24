import { useState } from 'react'
import type { ChatPrompt } from '../../../shared/chat.ts'
import { cardHeading } from './promptText.ts'

/**
 * The sentence the log's status region says when a request arrives: its card's heading, once (handoff session-page.md, Announcements). Not for the
 * requests already there when the page opened, and not while the message box has focus, where Juan is typing. It ends when no request waits.
 */
export function useRequestStatus(prompts: readonly ChatPrompt[], loaded: boolean, composerId: string): string {
  const [seen, setSeen] = useState<{ key: string | undefined; said: string }>({ key: undefined, said: '' })
  const key = prompts.map((p) => p.promptId).join(',')
  if (loaded && key !== seen.key) {
    // Set while rendering, from the change itself, as `useTurnStatus` does: the first read is a snapshot, not an event.
    const known = new Set(seen.key?.split(',') ?? [])
    const arrived = seen.key === undefined ? [] : prompts.filter((p) => !known.has(p.promptId))
    const said = !prompts.length ? '' : arrived.length && document.activeElement?.id !== composerId ? cardHeading(arrived[0]!) : seen.said
    setSeen({ key, said })
  }
  return seen.said
}
