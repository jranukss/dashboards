import { isoDate } from '../../../shared/dates.ts'
import { REASON } from '../../../shared/hooksReason.ts'
import type { HooksRecord } from '../../../shared/model.ts'

/** The Banner's tail while the hooks are not there. */
export const POLLING_TAIL = 'Tasks update every 3 seconds instead.'

/** "14:32" for a time today, "9 Nov 14:32" for an earlier day: when hook events were last seen. */
export function sinceText(ms: number, now = Date.now()): string {
  const at = new Date(ms)
  const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
  if (isoDate(at) === isoDate(new Date(now))) return time
  return `${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${time}`
}

/** What the hooks row says and offers, from the installer's last record (none yet reads as not installed). */
export type HooksView =
  | { kind: 'installed'; path: string; noEventsSince?: number }
  | { kind: 'not-installed'; why?: string }
  | { kind: 'cant-install'; why: string }

export function hooksView(record: HooksRecord | undefined): HooksView {
  if (record?.state === 'installed') return { kind: 'installed', path: record.path ?? '', ...(record.noEventsSince !== undefined && { noEventsSince: record.noEventsSince }) }
  if (record?.state === 'failed') {
    const why = record.reason ?? 'unknown reason'
    return record.reason === REASON.noHome ? { kind: 'not-installed', why } : { kind: 'cant-install', why }
  }
  return { kind: 'not-installed' }
}

/** The Banner on Home the first time, or undefined when there is nothing to say: removed by Juan, no Claude home (the CLI row says it), or already closed. */
export function noticeFor(record: HooksRecord | undefined, closed: boolean | undefined): { tone: 'neutral' | 'warning'; reason?: string } | undefined {
  if (closed || !record) return undefined
  if (record.state === 'installed') return { tone: 'neutral' }
  if (record.state === 'failed' && record.reason !== REASON.noHome) return { tone: 'warning', reason: record.reason ?? 'unknown reason' }
}
