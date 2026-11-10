import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { refreshCalendar } from '../data/api.ts'
import { useLoaded } from '../data/cache.ts'
import { AgendaPanel } from '../ds/organisms/AgendaPanel'
import type { useAgenda } from './useAgenda.ts'

/** The "Rest of today" panel in Home's side column, with Refresh calendar. */
export function AgendaSection({ agenda }: { agenda: ReturnType<typeof useAgenda> }) {
  const loaded = useLoaded()
  const root = useRef<HTMLDivElement>(null)
  const [refreshing, setRefreshing] = useState(false)
  const mounted = useRef(true)
  // A second press before the first has re-rendered still makes one call.
  const running = useRef(false)
  // True from pressing Refresh until it has answered: only then does the source line speak (AgendaPanel.md, Accessibility).
  const manual = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // The design-system source line is always polite, which would read "updated 4 min ago" every minute; it is silent unless a manual refresh is on its way or has just answered.
  useLayoutEffect(() => {
    root.current?.querySelector('.cc-panel__foot')?.setAttribute('aria-live', manual.current ? 'polite' : 'off')
    if (!refreshing) manual.current = false
  })

  const refresh = () => {
    if (running.current) return
    running.current = true
    manual.current = true
    setRefreshing(true)
    refreshCalendar()
      .catch(() => {})
      .finally(() => {
        running.current = false
        if (mounted.current) setRefreshing(false)
      })
  }

  return (
    <div ref={root}>
      <AgendaPanel meetings={agenda.rows} state={agenda.line.state} source={agenda.line.source} refreshing={refreshing} onRefresh={refresh} loading={!loaded} />
    </div>
  )
}
