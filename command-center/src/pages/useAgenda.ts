import { useMemo } from 'react'
import { useNow } from '../app/now.ts'
import { useFields } from '../data/cache.ts'
import { meetingRows, nextMeetingText, sourceLine } from './agendaView.ts'

/** What Home reads from the calendar cache: the header's meeting text and the agenda panel's rows and source line, all counted from the same clock. */
export function useAgenda() {
  const cache = useFields().calendar
  // The screen changes at each start and end, so a meeting reads "Now" and drops off on time, not up to a minute late.
  const moments = useMemo(() => (cache?.events ?? []).flatMap((e) => [e.start, e.end]), [cache])
  const now = useNow(moments)
  return {
    headline: nextMeetingText(cache, now),
    rows: meetingRows(cache?.events ?? [], now),
    line: sourceLine(cache, now),
  }
}
