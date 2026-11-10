import { useId, useMemo, useState } from 'react'
import { dueGroups } from '../../shared/counts.ts'
import { useToday } from '../app/today.ts'
import { useLoaded, useProjects, useTasks } from '../data/cache.ts'
import { Button } from '../ds/atoms/Button'
import { Select } from '../ds/atoms/Select'
import { Skeleton } from '../ds/atoms/Skeleton'
import { Combobox } from '../ds/molecules/Combobox'
import { DueRow } from '../ds/molecules/DueRow'
import { NavItem } from '../ds/molecules/NavItem'
import { PageHeader } from '../ds/organisms/PageHeader'
import { useAddTaskDialog } from '../features/dialogs/useAddTaskDialog.ts'
import { useOpenTask } from '../features/drawer/useOpenTask.ts'
import type { Project, Task } from '../../shared/model.ts'
import { COMBOBOX_OVER, DUE_GROUPS, dueRowProps, filterOptions, filterScope, noResultsText } from './dueView.ts'

const EMPTY_LINE = 'rounded-md border border-dashed border-line-control px-4 py-3 caption text-muted'

/** The open tasks with a due date, soonest first, grouped Overdue to Later (product/screens/due-dates.md). A row opens the task drawer over the page. */
export function DueDates() {
  const filterId = useId()
  const uid = useId()
  const { openAddTask } = useAddTaskDialog()
  const openTask = useOpenTask()
  const loaded = useLoaded()
  const { active } = useProjects()
  const tasks = useTasks()
  const dayIso = useToday()
  const today = useMemo(() => new Date(`${dayIso}T00:00:00`), [dayIso])
  const [picked, setPicked] = useState('all')
  const [noneOpen, setNoneOpen] = useState(false)

  const options = filterOptions(active)
  const { scope, value } = filterScope(picked, active)
  const filterLabel = options.find((o) => o.value === value)?.label ?? ''
  const groups = useMemo(() => dueGroups({ projects: active, tasks }, scope, today), [active, tasks, scope, today])
  const projects = useMemo(() => new Map<string, Project>(active.map((p) => [p.id, p])), [active])
  const dated = DUE_GROUPS.reduce((sum, g) => sum + groups[g.key].length, 0)
  const row = (task: Task) => (
    <li key={task.id}>
      <DueRow {...dueRowProps(task, task.projectId === undefined ? undefined : projects.get(task.projectId), today)} onClick={() => openTask(task.id)} />
    </li>
  )

  return (
    <>
      <PageHeader
        title="Due dates"
        meta="Open tasks with a due date, soonest first."
        actions={
          <>
            <div className="flex items-center gap-2">
              <label htmlFor={filterId} className="small font-semibold">
                Show
              </label>
              {options.length > COMBOBOX_OVER ? (
                <Combobox id={filterId} options={options} value={value} onChange={setPicked} />
              ) : (
                <Select id={filterId} options={options} value={value} onChange={(e) => setPicked(e.target.value)} />
              )}
            </div>
            <Button variant="primary" icon="plus" onClick={() => openAddTask()}>
              Add task
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-6" aria-busy={!loaded}>
        {!loaded ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={68} />
            ))}
          </div>
        ) : (
          <>
            {value !== 'all' && dated === 0 ? (
              <p className={EMPTY_LINE}>{noResultsText(filterLabel)}</p>
            ) : (
              DUE_GROUPS.map(({ key, label, empty }) => (
                <section key={key} aria-labelledby={`${uid}-${key}`} className="flex flex-col gap-2">
                  <h2 id={`${uid}-${key}`} className={`overline flex items-baseline gap-2 ${key === 'overdue' ? 'text-danger' : 'text-ink-2'}`}>
                    {label} <span className="mono-sm">{groups[key].length}</span>
                  </h2>
                  {groups[key].length ? <ul className="flex flex-col gap-2">{groups[key].map(row)}</ul> : <p className={EMPTY_LINE}>{empty}</p>}
                </section>
              ))
            )}
            <div className="flex flex-col gap-2">
              <NavItem
                label="No due date"
                meta={groups.none.length}
                metaLabel={groups.none.length === 1 ? 'open task' : 'open tasks'}
                expanded={noneOpen}
                controls={`${uid}-none`}
                onClick={() => setNoneOpen((v) => !v)}
              />
              <ul id={`${uid}-none`} hidden={!noneOpen} className="flex flex-col gap-2">
                {noneOpen && groups.none.map(row)}
              </ul>
              {noneOpen && !groups.none.length && <p className={EMPTY_LINE}>No open tasks without a due date.</p>}
            </div>
          </>
        )}
      </div>
    </>
  )
}
