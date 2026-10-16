import { useState } from 'react'
import { useStore } from '../state/store'
import type { Task } from '../state/types'
import { Button, Dot, Icon, OwnerTag, StatusChip, inputClass } from '../components/ui'
import { cx, daysUntil, parseISODate } from '../lib/util'

type Group = { key: string; label: string; tasks: Task[] }

/** Open tasks due today or overdue: the sidebar badge. */
export const dueSoonCount = (tasks: Task[]) => tasks.filter((t) => t.status !== 'done' && t.due && daysUntil(t.due) <= 0).length

function groupKey(diff: number) {
  if (diff < 0) return 'overdue'
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  if (diff < 7) return 'week'
  return 'later'
}

const GROUPS: { key: string; label: string }[] = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'tomorrow', label: 'Tomorrow' },
  { key: 'week', label: 'Next 7 days' },
  { key: 'later', label: 'Later' },
]

function relative(diff: number) {
  if (diff < 0) return `${-diff} d late`
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  return `in ${diff} d`
}

export function DueDatesView() {
  const s = useStore()
  const [projectId, setProjectId] = useState('all')
  const [showUndated, setShowUndated] = useState(false)

  const open = s.activeTasks.filter((t) => t.status !== 'done' && (projectId === 'all' || (projectId === 'general' ? !t.projectId : t.projectId === projectId)))
  const dated = open.filter((t) => t.due).sort((a, b) => a.due!.localeCompare(b.due!) || a.title.localeCompare(b.title))
  const undated = open.filter((t) => !t.due).sort((a, b) => b.updatedAt - a.updatedAt)
  const groups: Group[] = GROUPS.map((g) => ({ ...g, tasks: dated.filter((t) => groupKey(daysUntil(t.due!)) === g.key) })).filter((g) => g.tasks.length > 0)

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-5 px-4 py-6 sm:px-8 sm:py-7">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 flex-1 text-[26px] font-bold tracking-tight">Due dates</h1>
        <label htmlFor="due-project" className="sr-only">
          Project
        </label>
        <select id="due-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={inputClass.replace('w-full', 'w-auto')}>
          <option value="all">All tasks</option>
          <option value="general">General tasks</option>
          {s.activeProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <Button variant="primary" onClick={() => s.setDialog({ type: 'addTask', preset: projectId === 'general' ? { general: true } : { projectId: projectId === 'all' ? undefined : projectId } })}>
          <Icon name="plus" strokeWidth={2.4} />
          Add task
        </Button>
      </header>

      {dated.length === 0 && (
        <p className="m-0 rounded-xl border border-dashed border-line-2 bg-surface p-6 text-sm text-ink-2">
          No open tasks have a due date. Add one when you create a task, or from the task's details.
        </p>
      )}

      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`due-${g.key}`} className="flex flex-col gap-2">
          <h2 id={`due-${g.key}`} className={cx('m-0 flex items-center gap-2 text-sm font-semibold', g.key === 'overdue' ? 'text-danger' : 'text-ink-2')}>
            {g.label}
            <span className="font-mono text-xs font-normal text-muted">{g.tasks.length}</span>
          </h2>
          <ul className="m-0 flex list-none flex-col overflow-hidden rounded-xl border border-line bg-surface p-0">
            {g.tasks.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </ul>
        </section>
      ))}

      {undated.length > 0 && (
        <section aria-label="No due date" className="flex flex-col gap-2">
          <button type="button" aria-expanded={showUndated} onClick={() => setShowUndated((v) => !v)} className="flex min-h-9 items-center gap-2 self-start rounded-lg px-1 text-sm font-semibold text-ink-2 hover:text-ink cursor-pointer">
            <span aria-hidden="true" className={cx('inline-block transition-transform', showUndated && 'rotate-90')}>
              ›
            </span>
            No due date
            <span className="font-mono text-xs font-normal text-muted">{undated.length}</span>
          </button>
          {showUndated && (
            <ul className="cc-in m-0 flex list-none flex-col overflow-hidden rounded-xl border border-line bg-surface p-0">
              {undated.map((t) => (
                <TaskRow key={t.id} task={t} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

function TaskRow({ task }: { task: Task }) {
  const s = useStore()
  const p = s.projects.find((x) => x.id === task.projectId)
  const diff = task.due ? daysUntil(task.due) : null
  const date = task.due ? parseISODate(task.due) : null
  return (
    <li className="border-t border-line first:border-t-0">
      <button type="button" onClick={() => s.openTask(task.id)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-app cursor-pointer sm:gap-4 sm:px-4">
        <span className={cx('flex w-12 flex-none flex-col font-mono leading-tight', diff !== null && diff < 0 ? 'text-danger' : 'text-ink')}>
          {date ? (
            <>
              <span className="text-[13px] font-semibold">{date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
              <span className="text-xs text-muted">{date.toLocaleDateString('en-US', { weekday: 'short' })}</span>
            </>
          ) : (
            <span className="text-xs text-muted">—</span>
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-[15px] font-semibold">{task.title}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {p ? (
              <span className="flex items-center gap-1">
                <Dot color={p.color} size={8} />
                {p.name}
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <Icon name="list" size={12} />
                General
              </span>
            )}
            <StatusChip status={task.status} />
            {p && <OwnerTag owner={task.owner} />}
            {task.chat && (
              <span className="flex items-center gap-1 text-accent-ink">
                <Icon name="chat" size={12} />
                Conversation
              </span>
            )}
          </span>
        </span>
        {diff !== null && <span className={cx('flex-none text-xs font-medium', diff < 0 ? 'text-danger' : 'text-muted')}>{relative(diff)}</span>}
      </button>
    </li>
  )
}
