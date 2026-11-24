import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, RefObject } from 'react'
import { useLocation } from 'react-router'
import { useNow } from '../app/now.ts'
import { useFields, useLoaded, useProjects, useTasks } from '../data/cache.ts'
import { useLiveReadings } from '../data/live.ts'
import { useLiveChange } from '../data/useLiveChange.ts'
import { AttentionPanel } from '../ds/organisms/AttentionPanel'
import { ClaudeWorkingPanel } from '../ds/organisms/ClaudeWorkingPanel'
import { respondTo } from '../features/claude/respondClaude.ts'
import { useOpenAppSession } from '../features/claude/useOpenAppSession.ts'
import { TASK_PARAM, useOpenTask } from '../features/drawer/useOpenTask.ts'
import { waitingRows, workingRows, type WaitingRow } from './homePanels.ts'

/** The id the merged question toast links to (`/#waiting`). */
const WAITING_ID = 'waiting'

/** Rows shown before Show N more. Matches the panels' default `limit`. */
const FIRST_ROWS = 5

/**
 * Whether Show N more was pressed, and its handler. The button removes itself, so focus would drop to the page: once the
 * rest is shown, it goes to the first row that was added.
 */
function useShowMore(root: RefObject<HTMLElement | null>, row: string, target: string): [boolean, () => void] {
  const [showAll, setShowAll] = useState(false)
  const pressed = useRef(false)
  useEffect(() => {
    if (!showAll || !pressed.current) return
    pressed.current = false
    root.current?.querySelectorAll(row)[FIRST_ROWS]?.querySelector<HTMLElement>(target)?.focus()
  }, [showAll, root, row, target])
  return [
    showAll,
    () => {
      pressed.current = true
      setShowAll(true)
    },
  ]
}

/** Which of the questions the page cuts at four lines really overflow, measured on the page (the width decides). One that is open stays as it was. */
function useCutQuestions(list: RefObject<HTMLElement | null>, shown: readonly WaitingRow[], open: ReadonlySet<string>) {
  const [cut, setCut] = useState<ReadonlySet<string>>(new Set())
  useLayoutEffect(() => {
    const measure = () => {
      const items = list.current?.querySelectorAll('.cc-attn__item') ?? []
      setCut((before) => {
        const next = new Set(before)
        shown.forEach(({ id }, i) => {
          const text = items[i]?.querySelector('.cc-attn__q--clamp')
          if (!text) return
          if (text.scrollHeight > text.clientHeight) next.add(id!)
          else next.delete(id!)
        })
        return next.size === before.size && [...next].every((id) => before.has(id)) ? before : next
      })
    }
    measure()
    if (!list.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(list.current)
    return () => observer.disconnect()
  }, [shown, open, list])
  return cut
}

/** Waiting for you: the questions Claude is waiting on, answered from here (flows/answer-claude.md). `pulse` is a count that rose while the page was open. */
export function WaitingPanel({ pulse }: { pulse: boolean }) {
  const loaded = useLoaded()
  const tasks = useTasks()
  const { active } = useProjects()
  const openIn = useFields().settings?.openIn ?? 'desktop'
  const openTask = useOpenTask()
  const openApp = useOpenAppSession()
  const now = useNow()
  const { hash, key } = useLocation()
  const root = useRef<HTMLDivElement>(null)
  const [showAll, showMore] = useShowMore(root, '.cc-attn__item', '.cc-attn__open')
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const rows = useMemo(() => waitingRows(tasks, active, now), [tasks, active, now])
  const shown = useMemo(() => (showAll ? rows : rows.slice(0, FIRST_ROWS)), [rows, showAll])
  const cut = useCutQuestions(root, shown, open)

  // `/#waiting` focuses the panel, which scrolls it into view, again each time the toast links to it.
  useEffect(() => {
    if (hash !== `#${WAITING_ID}` || !loaded) return
    const panel = root.current?.querySelector('section')
    if (!panel) return
    panel.tabIndex = -1
    panel.focus()
  }, [hash, key, loaded])

  const byId = new Map(tasks.map((t) => [t.id, t] as const))
  const items = rows.map((row) => {
    const task = byId.get(row.id!)!
    const expanded = open.has(row.id!)
    return {
      ...row,
      long: cut.has(row.id!) || expanded,
      expanded,
      onToggle: () => setOpen((before) => (before.has(row.id!) ? new Set([...before].filter((id) => id !== row.id)) : new Set(before).add(row.id!))),
      onOpen: () => openTask(task.id),
      onRespond: () => respondTo(task, openIn, openTask, openApp),
    }
  })
  return (
    <div ref={root} id={WAITING_ID}>
      <AttentionPanel items={items} pulse={pulse} showAll={showAll} onShowAll={showMore} loading={!loaded} />
    </div>
  )
}

/** Claude is working on: the tasks with a live session, each opening its drawer. */
export function WorkingPanel() {
  const loaded = useLoaded()
  const tasks = useTasks()
  const { active } = useProjects()
  const live = useLiveReadings()
  const openTask = useOpenTask()
  const now = useNow()
  const root = useRef<HTMLDivElement>(null)
  const [showAll, showMore] = useShowMore(root, '.cc-work__list > li', '.cc-work__row')
  const entries = useMemo(() => new Map([...live].map(([id, reading]) => [id, reading.entry] as const)), [live])
  const rows = useMemo(() => workingRows(tasks, active, entries, now), [tasks, active, entries, now])
  const running = new Set(rows.map((r) => r.id))
  const pulsing = useLiveChange(
    'home-working',
    loaded ? Object.fromEntries(tasks.filter((t) => live.has(t.id) || running.has(t.id)).map((t) => [t.id, { state: running.has(t.id) ? 'working' : 'none', seeded: live.get(t.id)?.seeded }])) : undefined,
  )

  // A plain click on a row opens the drawer over Home (Back closes it); any other click follows the link to `/?task=<id>`.
  const open = (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const link = (e.target as Element).closest('a[href]')
    const id = link && new URL((link as HTMLAnchorElement).href).searchParams.get(TASK_PARAM)
    if (!id) return
    e.preventDefault()
    openTask(id)
  }
  return (
    <div ref={root} onClick={open}>
      <ClaudeWorkingPanel
        items={rows.map((row) => ({ ...row, href: `/?${TASK_PARAM}=${encodeURIComponent(row.id!)}` }))}
        pulse={pulsing.size > 0}
        showAll={showAll}
        onShowAll={showMore}
        loading={!loaded}
      />
    </div>
  )
}
