import { useState } from 'react'
import { useStore } from '../state/store'
import type { Status } from '../state/types'
import { STATUS_ORDER } from '../state/types'
import { Button, Card, Dot, Icon, Kbd, Pulse, StatusChip, statusBarColor } from '../components/ui'
import { ago, clock, countdown, duration, greeting, longDate, waitedFor } from '../lib/util'
import { PrBadge } from '../components/git'

export function QuickActions({ projectId }: { projectId?: string }) {
  const s = useStore()
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" onClick={() => s.setDialog({ type: 'addTask', preset: { projectId } })}>
        <Icon name="plus" strokeWidth={2.4} />
        Add task
      </Button>
      <Button onClick={() => s.setDialog({ type: 'run' })}>
        <Icon name="play" />
        Run task with Claude
      </Button>
    </div>
  )
}

export function CommandTrigger() {
  const s = useStore()
  return (
    <button
      type="button"
      onClick={() => s.setDialog({ type: 'command' })}
      className="flex min-h-13 w-full items-center gap-3 rounded-xl border border-line-2 bg-surface px-4 text-left text-[15px] text-muted hover:border-accent cursor-pointer"
    >
      <Icon name="spark" size={18} className="text-accent" />
      <span className="min-w-0 flex-1 truncate">Tell Claude what to do: “add a task to Dashboards: hook up calendar, due Friday”</span>
      <Kbd>Ctrl K</Kbd>
    </button>
  )
}

function WaitingForYou() {
  const s = useStore()
  const waiting = s.activeTasks.filter((t) => t.status === 'waiting' && t.owner === 'claude' && !t.session?.viewed).sort((a, b) => b.updatedAt - a.updatedAt)
  const project = (id?: string) => s.projects.find((p) => p.id === id)
  return (
    <Card className="flex flex-col gap-3.5 p-5">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span aria-hidden="true" className="size-2.5 rounded-full bg-wait" />
        <h2 className="m-0 text-base font-bold">Waiting for you</h2>
        <span className="text-[13px] text-muted">
          {waiting.length === 0 ? 'Nothing needs you right now' : `${waiting.length} Claude ${waiting.length === 1 ? 'session' : 'sessions'} handed the turn back`}
        </span>
      </div>
      {waiting.length === 0 && <p className="m-0 rounded-lg bg-app px-4 py-3 text-sm text-ink-2">When a Claude session stops to ask you something, it shows up here and you get a notification.</p>}
      {waiting.map((t) => {
        const p = project(t.projectId)
        return (
          <div key={t.id + t.updatedAt} className="cc-in cc-flash flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[10px] border border-[#F6D9B8] bg-wait-bg p-3.5">
            <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1">
              <div className="flex items-center gap-1.5 text-xs text-muted">
                {p && <Dot color={p.color} />}
                {p?.name} · waiting {waitedFor(t.updatedAt, s.now)}
              </div>
              <button type="button" onClick={() => s.openTask(t.id)} className="text-left text-[15px] font-semibold hover:underline cursor-pointer">
                {t.title}
              </button>
              <p className="m-0 text-sm leading-snug text-ink-2">Claude: “{t.session?.question}”</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="dark" onClick={() => s.openTask(t.id)}>
                Reply
              </Button>
              <Button onClick={() => s.toast(`Opening session ${t.session?.id.slice(0, 8)}… in Claude`, 'info')}>Open in Claude</Button>
              <Button
                variant="ghost"
                onClick={() => {
                  s.markViewed(t.id)
                  s.toast('Marked as viewed. It stays in Waiting for you on the board.')
                }}
              >
                Viewed
              </Button>
            </div>
          </div>
        )
      })}
    </Card>
  )
}

function StatusTiles() {
  const s = useStore()
  const count = (st: Status) => s.activeTasks.filter((t) => t.status === st).length
  return (
    <section aria-labelledby="all-tasks" className="flex flex-col gap-3">
      <h2 id="all-tasks" className="m-0 text-base font-bold">
        All tasks
      </h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-3">
        {STATUS_ORDER.map((st) => (
          <Card key={st} className="flex flex-col items-start gap-2 p-3.5">
            <StatusChip status={st} />
            <span className="font-mono text-[28px] font-medium tabular-nums">{count(st)}</span>
          </Card>
        ))}
      </div>
    </section>
  )
}

function ProjectCards() {
  const s = useStore()
  return (
    <section aria-labelledby="projects-h" className="flex flex-col gap-3">
      <div className="flex items-baseline gap-2.5">
        <h2 id="projects-h" className="m-0 text-base font-bold">
          Projects
        </h2>
        <span className="text-[13px] text-muted">Bars show tasks by status</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3">
        {s.activeProjects.map((p) => {
          const tasks = s.tasks.filter((t) => t.projectId === p.id)
          const by = (st: Status) => tasks.filter((t) => t.status === st).length
          const summary = STATUS_ORDER.filter((st) => st !== 'done' && by(st))
            .map((st) => `${by(st)} ${st === 'in_progress' ? 'in progress' : st === 'waiting' ? 'waiting' : st === 'review' ? 'in review' : 'pending'}`)
            .join(' · ')
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => s.setView({ name: 'project', projectId: p.id })}
              className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4 text-left hover:border-line-2 hover:shadow-sm cursor-pointer"
            >
              <span className="flex w-full items-center gap-2.5">
                <Dot color={p.color} />
                <span className="flex-1 text-[15px] font-semibold">{p.name}</span>
                <span className="truncate font-mono text-xs text-muted">{p.folder ? p.folder.split(/[\\/]/).slice(-2).join('/') : 'no folder'}</span>
              </span>
              <span aria-hidden="true" className="flex h-2 w-full gap-0.5 overflow-hidden rounded bg-pending-soft">
                {STATUS_ORDER.map((st) => (by(st) ? <span key={st} style={{ flex: by(st), background: statusBarColor[st] }} /> : null))}
              </span>
              <span className="text-[13px] text-ink-2">{summary || 'All done'}</span>
              <span className="text-xs text-muted">
                {s.git[p.id]?.isRepo ? (() => { const n = s.git[p.id].prs.filter((x) => x.state === 'open').length; return `${n} open pull ${n === 1 ? 'request' : 'requests'} · ${s.git[p.id].currentBranch}` })() : 'Plain folder'}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function MeetingsPanel() {
  const s = useStore()
  const [updated, setUpdated] = useState(() => Date.now() - 4 * 60_000)
  const [refreshing, setRefreshing] = useState(false)
  const upcoming = s.meetings.filter((m) => m.end > s.now).sort((a, b) => a.start - b.start)
  const [next, ...rest] = upcoming
  const refresh = () => {
    setRefreshing(true)
    setTimeout(() => {
      setRefreshing(false)
      setUpdated(Date.now())
      s.toast('Meetings refreshed from Google Calendar')
    }, 1200)
  }
  return (
    <Card className="flex flex-col gap-3.5 p-5">
      <div className="flex items-center gap-2.5">
        <Icon name="calendar" size={18} />
        <h2 className="m-0 flex-1 text-base font-bold">Rest of today</h2>
        <button
          type="button"
          aria-label="Refresh meetings"
          title="Refresh meetings"
          onClick={refresh}
          disabled={refreshing}
          className="inline-flex size-11 items-center justify-center rounded-[10px] border border-line text-ink-2 hover:bg-app cursor-pointer disabled:opacity-60"
        >
          <span className={refreshing ? 'animate-spin' : ''}>
            <Icon name="refresh" />
          </span>
        </button>
      </div>
      {!next && <p className="m-0 text-sm text-ink-2">No more meetings today.</p>}
      {next && (
        <div className="flex flex-col gap-2.5 rounded-xl bg-ink p-4 text-white">
          <div className="flex items-center gap-2 text-[13px] text-[#C9CDD6]">
            <span className="rounded-md bg-accent px-2 py-0.5 font-semibold text-white">{countdown(next.start, next.end, s.now)}</span>
            <span className="font-mono">
              {clock(next.start)} – {clock(next.end)}
            </span>
          </div>
          <div className="text-[17px] font-semibold">{next.title}</div>
          <div className="text-[13px] text-[#C9CDD6]">
            {next.attendees} attendees · {next.location}
          </div>
          <div className="flex flex-wrap gap-2">
            {next.joinUrl ? (
              <a href={next.joinUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-white px-4 text-sm font-semibold text-ink hover:bg-[#E9EBEF]">
                <Icon name="video" />
                Join
              </a>
            ) : null}
          </div>
        </div>
      )}
      {rest.map((m) => (
        <div key={m.id} className="flex items-center gap-3 border-t border-[#EEF0F3] pt-2.5">
          <span className="w-12 font-mono text-[13px] text-ink-2">{clock(m.start)}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{m.title}</div>
            <div className="text-xs text-muted">
              {duration(m.start, m.end)} · {m.location}
            </div>
          </div>
          {m.joinUrl && (
            <a href={m.joinUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-2 text-sm font-semibold text-accent hover:bg-app">
              <Icon name="video" size={14} />
              Join
            </a>
          )}
        </div>
      ))}
      <div className="text-xs text-muted">From Google Calendar · updated {ago(updated, s.now)} · refreshes every 10 min</div>
    </Card>
  )
}

function WorkingOn() {
  const s = useStore()
  const running = s.activeTasks.filter((t) => t.status === 'in_progress' && t.owner === 'claude' && t.session)
  return (
    <Card className="flex flex-col gap-1 p-5">
      <div className="mb-1 flex items-center gap-2.5">
        <Pulse />
        <h2 className="m-0 text-base font-bold">Claude is working on</h2>
      </div>
      {running.length === 0 && <p className="m-0 text-sm text-ink-2">No Claude sessions are running.</p>}
      {running.map((t) => (
        <button key={t.id} type="button" onClick={() => s.openTask(t.id)} className="flex flex-col gap-0.5 border-t border-[#EEF0F3] py-2.5 text-left hover:bg-app cursor-pointer">
          <span className="text-sm font-semibold">{t.title}</span>
          <span className="text-xs text-muted">
            {s.projects.find((p) => p.id === t.projectId)?.name} · {t.session!.activity} · {ago(t.session!.lastActivityAt, s.now)}
          </span>
        </button>
      ))}
    </Card>
  )
}

export function Home() {
  const s = useStore()
  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-6 px-4 py-6 sm:px-8 sm:py-7">
      <header className="flex flex-wrap items-center gap-4">
        <div className="flex-[1_1_220px]">
          <div className="text-[13px] text-muted">
            {longDate(s.now)} · {clock(s.now)}
          </div>
          <h1 className="m-0 mt-1 text-[26px] font-bold tracking-tight">{greeting(s.now)}, Juan</h1>
        </div>
        <QuickActions />
      </header>
      <CommandTrigger />
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-6">
          <WaitingForYou />
          <StatusTiles />
          <ProjectCards />
        </div>
        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          <MeetingsPanel />
          <PullRequests />
          <WorkingOn />
        </aside>
      </div>
    </div>
  )
}

function PullRequests() {
  const s = useStore()
  const rank = { passing: 0, failing: 1, running: 2 } as const
  const prs = Object.entries(s.git)
    .filter(([projectId]) => s.activeProjects.some((p) => p.id === projectId))
    .flatMap(([projectId, g]) => g.prs.filter((p) => p.state === 'open').map((pr) => ({ projectId, pr })))
    .sort((a, b) => rank[a.pr.checks] - rank[b.pr.checks] || b.pr.updatedAt - a.pr.updatedAt)
  return (
    <Card className="flex flex-col gap-1 p-5">
      <h2 className="m-0 mb-1 text-base font-bold">Pull requests</h2>
      {prs.length === 0 && <p className="m-0 text-sm text-ink-2">No open pull requests.</p>}
      {prs.map(({ projectId, pr }) => {
        const p = s.projects.find((x) => x.id === projectId)
        return (
          <div key={projectId + pr.number} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5 first:border-t-0">
            <button
              type="button"
              onClick={() => (pr.taskId ? s.openTask(pr.taskId) : s.setView({ name: 'project', projectId, tab: 'code' }))}
              className="flex min-w-0 flex-1 flex-col gap-1 text-left cursor-pointer"
            >
              <span className="truncate text-sm font-semibold hover:underline">{pr.title}</span>
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                {p && <Dot color={p.color} size={8} />}
                {p?.name}
                <PrBadge pr={pr} />
              </span>
            </button>
            {pr.checks === 'passing' && (
              <Button
                variant="dark"
                size="sm"
                className="min-h-9"
                onClick={() => {
                  s.mergePr(projectId, pr.number)
                  s.toast(`Merged #${pr.number} into ${pr.base}${pr.taskId ? '. Task moved to Done.' : ''}`)
                }}
              >
                Merge
              </Button>
            )}
          </div>
        )
      })}
    </Card>
  )
}
