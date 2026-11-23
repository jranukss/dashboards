/** What a project's Claude sessions tab shows of each session, kept apart from the component so each wording is testable (product/v2/flows/project-and-general-sessions.md, C-SES-1 to C-SES-14). */
import type { ClaudeSession } from '../../../shared/model.ts'
import { duration } from '../../../shared/dates.ts'
import type { SessionState } from '../../ds/atoms/SessionBadge'

/** The newest sessions the tab lists before "Show older (N)" (C-SES-9). */
export const SHOWN = 20

const activityAt = (s: ClaudeSession) => s.lastActivityAt ?? s.updatedAt

/** Waiting for Juan first, then working, then the rest, each group by last activity, newest first. Returns a new array. */
export function orderSessions(sessions: readonly ClaudeSession[]): ClaudeSession[] {
  const rank = (s: ClaudeSession) => (s.state === 'waiting' ? 0 : s.state === 'working' ? 1 : 2)
  return [...sessions].sort((a, b) => rank(a) - rank(b) || activityAt(b) - activityAt(a))
}

export const waitingCount = (sessions: readonly ClaudeSession[]): number => sessions.filter((s) => s.state === 'waiting').length

/** C-SES-14: "‹n› waiting for you · ‹n› working", a part with 0 left out, nothing when both are 0. */
export function summaryLine(sessions: readonly ClaudeSession[]): string | undefined {
  const waiting = waitingCount(sessions)
  const working = sessions.filter((s) => s.state === 'working').length
  const parts = [waiting ? `${waiting} waiting for you` : '', working ? `${working} working` : ''].filter(Boolean)
  return parts.length ? parts.join(' · ') : undefined
}

/** The row's state word: a failed session reads as Stopped, as on the session page. */
export const rowState = (s: ClaudeSession): SessionState => (s.state === 'failed' ? 'stopped' : s.state)

/** The row's last line: the request while it waits, else Claude's last text, else why it failed. */
export function rowLine(s: ClaudeSession): string | undefined {
  if (s.state === 'waiting' && s.question) return s.question
  if (s.state === 'failed' && s.error) return s.error
  return s.finalText
}

/** C-SES-2: "Last active just now / 4 min ago / 3 h ago / Nov 17". */
export function lastActiveText(s: ClaudeSession, now: number): string {
  const ago = duration(now - activityAt(s), now)
  return ago === 'now' ? 'Last active just now' : /\d (min|h)$/.test(ago) ? `Last active ${ago} ago` : `Last active ${ago}`
}
