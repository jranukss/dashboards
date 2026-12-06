import { useLocation } from 'react-router'
import type { MachineReport, MachineRow } from '../../shared/machine.ts'
import type { CalendarCache } from '../../shared/model.ts'
import { isRunning } from '../../shared/sessions.ts'
import { useDueBadge, useFields, useLoaded, useOpenCounts, useProjects, useSessions } from '../data/cache.ts'
import { useNewProjectDialog } from '../features/dialogs/useNewProjectDialog.ts'
import { Sidebar, type SidebarProject, type SidebarProps } from '../ds/organisms/Sidebar'
import { activeId } from './activeId.ts'
import { useInAppLinks } from './inAppLinks.ts'
import { useMachineReport } from './useMachineReport.ts'
import { useToday } from './today.ts'
import { timeOf } from '../pages/agendaView.ts'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MACHINE = '/settings#machine'

/** The calendar's line from its cache, which follows every refresh; undefined with no cache (the machine report speaks then). */
function calendarLine(cache: CalendarCache | undefined): NonNullable<SidebarProps['status']>[number] | undefined {
  if (!cache) return undefined
  if (cache.state === 'ok') return { label: 'Google Calendar via connector', href: MACHINE }
  if (cache.state === 'disconnected') return { label: 'Google Calendar not connected', ok: false, href: MACHINE }
  return { label: `Google Calendar unavailable${cache.fetchedAt === undefined ? '' : ` · last updated ${timeOf(cache.fetchedAt)}`}`, ok: false, href: MACHINE }
}

/** The connection lines at the bottom (Sidebar.md): Claude CLI, and the calendar from its cache, or from its machine row once that has been checked; then the helper's line while sessions work (C-HLP-20). */
function statusLines(report: MachineReport | undefined, cache: CalendarCache | undefined, working: number): NonNullable<SidebarProps['status']> {
  const lines: NonNullable<SidebarProps['status']> = []
  if (report) lines.push(...connectionLines(report, cache))
  if (working > 0) lines.push({ label: `Background helper: ${working} working`, href: MACHINE, live: true })
  return lines
}

function connectionLines(report: MachineReport, cache: CalendarCache | undefined): NonNullable<SidebarProps['status']> {
  const row = (id: MachineRow['id']) => report.rows.find((r) => r.id === id)
  const lines: NonNullable<SidebarProps['status']> = []
  const cli = row('claude-cli')
  if (cli) lines.push(cli.state === 'found' ? { label: 'Claude CLI connected · saving to data/', href: MACHINE } : { label: 'Claude CLI not found', ok: false, href: MACHINE })
  const calendar = row('calendar')
  const line = calendarLine(cache)
  if (line) lines.push(line)
  else if (calendar && calendar.state !== 'pending') lines.push(calendar.state === 'found' ? { label: 'Google Calendar via connector', href: MACHINE } : { label: 'Google Calendar unavailable', ok: false, href: MACHINE })
  return lines
}

/**
 * The live Sidebar: projects, counts and the Due dates badge from the data cache, the status lines from `/api/machine`. Links
 * navigate inside the app (the design-system rows are plain anchors); `onNavigate` lets the shell close its overlay.
 */
export function SidebarContainer({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname, search } = useLocation()
  const loaded = useLoaded()
  const { active, archived } = useProjects()
  const open = useOpenCounts()
  const today = useToday()
  const due = useDueBadge(today)
  const fields = useFields()
  const notebook = fields.notebooks?.[0]
  const report = useMachineReport()
  // Working or waiting, as the helper counts them: the cache follows every session event.
  const working = useSessions().filter(isRunning).length
  const newProject = useNewProjectDialog()
  const current = activeId(pathname)
  const onArchivedPage = archived.some((p) => p.id === current)

  const project = (p: { id: string; name: string; color: SidebarProject['color'] }, count?: number): SidebarProject => ({ id: p.id, name: p.name, color: p.color, count, href: `/projects/${p.id}` })
  const dueWeekday = notebook?.dueWeekday ?? 2
  const nav: NonNullable<SidebarProps['nav']> = [
    { id: 'home', label: 'Home', icon: 'home', href: '/' },
    { id: 'due', label: 'Due dates', icon: 'calendar', meta: loaded ? due.count : undefined, metaTone: due.overdue ? 'danger' : undefined, href: '/due' },
    { id: 'general', label: 'General tasks', icon: 'list', meta: loaded ? open.general : undefined, href: '/general' },
    { id: 'conversations', label: 'General conversations', icon: 'chat', href: '/conversations' },
  ]

  const onClick = useInAppLinks(onNavigate, `${pathname}${search}`)

  return (
    // `contents` keeps the wrapper out of the shell's layout; it only catches the rows' clicks.
    <div className="contents" onClick={onClick}>
      {/* The ds Sidebar reads `archivedOpen` once, so the key remounts it open when an archived project's page is reached (Sidebar.md). */}
      <Sidebar
        key={String(onArchivedPage)}
        archivedOpen={onArchivedPage}
        // An empty id keeps the Sidebar's default (Home) off an address that belongs to no row.
        active={current ?? ''}
        nav={nav}
        notebooks={[{ id: 'weekly-sync', label: 'Weekly sync notes', meta: new Date(`${today}T00:00:00`).getDay() === dueWeekday ? 'due today' : `due ${WEEKDAYS[dueWeekday]}`, href: '/notebooks/weekly-sync' }]}
        projects={active.map((p) => project(p, loaded ? (open.byProject[p.id] ?? 0) : undefined))}
        archived={archived.map((p) => project(p))}
        settingsHref="/settings"
        status={statusLines(report, fields.calendar, working)}
        onNewProject={newProject.open}
      />
    </div>
  )
}
