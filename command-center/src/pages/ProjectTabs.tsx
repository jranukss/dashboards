import { useLayoutEffect, useRef } from 'react'
import { Tabs } from '../ds/molecules/Tabs'
import { useWaitingSessions } from '../features/projectSessions/newSession.ts'
import { carryTabFocus, takeCarriedTabFocus } from './tabFocus.ts'

/**
 * The Board / Context / Claude sessions strip. Each tab is its own page, so the strip is mounted again on a switch and the focused tab link
 * goes with the old page; the new strip then takes focus on its active tab, so the keyboard path (header, tabs, content)
 * goes on (T03.03 rule: focus never drops to BODY). Only a switch that started from a focused tab, or from `carryTabFocus`,
 * moves focus: a page load or a sidebar link does not.
 */
export function ProjectTabs({ id, active, count, ready }: { id: string; active: 'board' | 'context' | 'sessions'; count?: number; ready: boolean }) {
  const strip = useRef<HTMLDivElement>(null)
  const waiting = useWaitingSessions(id)
  useLayoutEffect(() => {
    const el = strip.current
    if (takeCarriedTabFocus()) {
      el?.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
    }
    return () => {
      // Still attached here, so the focused element is known.
      if (el?.contains(document.activeElement)) carryTabFocus()
    }
  }, [])
  return (
    <div ref={strip} className="contents">
      <Tabs
        label="Project sections"
        active={active}
        tabs={[
          { id: 'board', label: 'Board', count: ready ? count : undefined, href: `/projects/${id}` },
          { id: 'context', label: 'Context', href: `/projects/${id}/context` },
          { id: 'sessions', label: 'Claude sessions', count: ready && waiting > 0 ? waiting : undefined, countLabel: 'waiting for you', href: `/projects/${id}/sessions` },
        ]}
      />
    </div>
  )
}
