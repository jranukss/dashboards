import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { MachineReport, MachineRow } from '../../shared/machine.ts'
import { fetchMachine } from '../data/api.ts'
import { useDueBadge, useFields, useLoaded, useOpenCounts, useProjects } from '../data/cache.ts'
import { Sidebar, type SidebarProject, type SidebarProps } from '../ds/organisms/Sidebar'
import { activeId } from './activeId.ts'
import { useToday } from './today.ts'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MACHINE = '/settings#machine'

/** The connection lines at the bottom (Sidebar.md): Claude CLI, and the calendar once its row has been checked. */
function statusLines(report: MachineReport | undefined): NonNullable<SidebarProps['status']> {
  if (!report) return []
  const row = (id: MachineRow['id']) => report.rows.find((r) => r.id === id)
  const lines: NonNullable<SidebarProps['status']> = []
  const cli = row('claude-cli')
  if (cli) lines.push(cli.state === 'found' ? { label: 'Claude CLI connected · saving to data/', href: MACHINE } : { label: 'Claude CLI not found', ok: false, href: MACHINE })
  const calendar = row('calendar')
  if (calendar && calendar.state !== 'pending') lines.push(calendar.state === 'found' ? { label: 'Google Calendar via connector', href: MACHINE } : { label: 'Google Calendar unavailable', ok: false, href: MACHINE })
  return lines
}

/** The machine report, fetched once; the lines stay out when the server does not answer. */
function useMachineReport() {
  const [report, setReport] = useState<MachineReport>()
  useEffect(() => {
    let current = true
    fetchMachine().then((r) => current && setReport(r), () => {})
    return () => {
      current = false
    }
  }, [])
  return report
}

/**
 * The live Sidebar: projects, counts and the Due dates badge from the data cache, the status lines from `/api/machine`. Links
 * navigate inside the app (the design-system rows are plain anchors); `onNavigate` lets the shell close its overlay.
 */
export function SidebarContainer({ onNavigate }: { onNavigate?: () => void }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const loaded = useLoaded()
  const { active, archived } = useProjects()
  const open = useOpenCounts()
  const today = useToday()
  const due = useDueBadge(today)
  const notebook = useFields().notebooks?.[0]
  const report = useMachineReport()
  const box = useRef<HTMLDivElement>(null)
  const current = activeId(pathname)
  const onArchivedPage = archived.some((p) => p.id === current)

  // The disclosure opens by itself on an archived project's page (Sidebar.md); the design-system Sidebar only reads its initial state.
  useEffect(() => {
    if (onArchivedPage) box.current?.querySelector<HTMLButtonElement>('.cc-side__archived[aria-expanded="false"]')?.click()
  }, [onArchivedPage, current])

  const project = (p: { id: string; name: string; color: SidebarProject['color'] }, count?: number): SidebarProject => ({ id: p.id, name: p.name, color: p.color, count, href: `/projects/${p.id}` })
  const dueWeekday = notebook?.dueWeekday ?? 2
  const nav: NonNullable<SidebarProps['nav']> = [
    { id: 'home', label: 'Home', icon: 'home', href: '/' },
    { id: 'due', label: 'Due dates', icon: 'calendar', meta: loaded ? due.count : undefined, metaTone: due.overdue ? 'danger' : undefined, href: '/due' },
    { id: 'general', label: 'General tasks', icon: 'list', meta: loaded ? open.general : undefined, href: '/general' },
  ]

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const link = (e.target as Element).closest('a[href]')
    if (!link || link.getAttribute('target')) return
    const url = new URL((link as HTMLAnchorElement).href)
    if (url.origin !== location.origin) return
    e.preventDefault()
    navigate(`${url.pathname}${url.search}${url.hash}`)
    onNavigate?.()
  }

  return (
    // `contents` keeps the wrapper out of the shell's layout; it only catches the rows' clicks.
    <div ref={box} className="contents" onClick={onClick}>
      <Sidebar
        active={current}
        nav={nav}
        notebooks={[{ id: 'weekly-sync', label: 'Weekly sync notes', meta: new Date(`${today}T00:00:00`).getDay() === dueWeekday ? 'due today' : `due ${WEEKDAYS[dueWeekday]}`, href: '/notebooks/weekly-sync' }]}
        projects={active.map((p) => project(p, loaded ? (open.byProject[p.id] ?? 0) : undefined))}
        archived={archived.map((p) => project(p))}
        settingsHref="/settings"
        status={statusLines(report)}
      />
    </div>
  )
}
