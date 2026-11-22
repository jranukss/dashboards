import { useState } from 'react'

/**
 * The one sentence the log's status region announces per event (handoff session-page.md, Announcements) and whether the working dot
 * pulses: only for a change seen while the page is open, never for the state it opened in (Q-048, Q-051). `finished` is the sentence
 * for a turn that ended (the stopped or error row's text, or "Claude finished").
 */
export function useTurnStatus(liveState: string | undefined, finished: string) {
  const [seen, setSeen] = useState<{ state: string | undefined; status: string; pulse: boolean }>({ state: undefined, status: '', pulse: false })
  if (liveState !== undefined && liveState !== seen.state) {
    // Set while rendering, from the change itself: the first state the page reads is a snapshot, not an event.
    const first = seen.state === undefined
    const status = first ? '' : liveState === 'working' ? 'Claude is working' : liveState === 'waiting' ? 'Waiting for you' : finished
    setSeen({ state: liveState, status, pulse: !first && (liveState === 'working' || liveState === 'waiting') })
  }
  return seen
}
