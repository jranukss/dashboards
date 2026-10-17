import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEventHandler, MouseEventHandler, ReactNode, TouchEventHandler } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, getFirstCollision, pointerWithin, rectIntersection, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import type { Announcements, CollisionDetection, DragEndEvent, DragOverEvent, KeyboardCoordinateGetter, UniqueIdentifier } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useStore } from '../state/store'
import type { ProjectTab } from '../state/store'
import type { Status, Task } from '../state/types'
import { STATUS_LABEL, STATUS_ORDER } from '../state/types'
import { Button, Dot, Icon, OwnerTag, Pulse, Segmented, StatusChip } from '../components/ui'
import { BranchTag, PrBadge } from '../components/git'
import { QuickActions } from './Home'
import { ProjectCode } from './ProjectCode'
import { ProjectContext } from './ProjectContext'
import { CloseProjectButton } from '../features/CloseProject'
import { byOrder } from '../lib/order'
import { ago, cx, daysUntil, formatDue } from '../lib/util'

type Filter = 'all' | 'claude' | 'you'
type Columns = Record<Status, string[]>

const colId = (st: Status) => `col:${st}`
const isColId = (id: UniqueIdentifier): id is `col:${Status}` => String(id).startsWith('col:')

// The mouseup that ends a drag also fires a click on the card; ignore it so the drawer does not open.
let lastDragEnd = 0

function TaskCardBody({ task, readOnly, handle }: { task: Task; readOnly: boolean; handle?: ReactNode }) {
  const s = useStore()
  const g = s.git[task.projectId ?? '']
  const pr = task.pr ? g?.prs.find((p) => p.number === task.pr) : undefined
  const branch = task.session?.branch && task.session.branch !== g?.defaultBranch ? task.session.branch : undefined
  const waiting = task.status === 'waiting'
  const muted = waiting && task.session?.viewed
  return (
    <div
      className={cx(
        'group relative flex flex-col gap-2 rounded-[10px] border bg-surface p-3 shadow-[0_1px_2px_rgba(21,23,28,0.06)] hover:shadow-md',
        !readOnly && 'cursor-grab active:cursor-grabbing',
        waiting && !muted ? 'border-wait-line' : 'border-line',
      )}
    >
      <div className="flex items-start gap-1">
        <button
          type="button"
          onClick={() => Date.now() - lastDragEnd > 250 && s.openTask(task.id)}
          className="flex-1 text-left text-sm leading-snug font-semibold after:absolute after:inset-0 cursor-pointer"
        >
          {task.title}
        </button>
        {handle}
      </div>
      {waiting && task.session?.question && (
        <p className={cx('m-0 rounded-lg p-2 text-[13px] leading-snug', muted ? 'bg-app text-ink-2' : 'bg-wait-bg text-[#5C3300]')}>
          {muted ? 'Viewed · ' : ''}Claude asks: “{task.session.question.length > 90 ? task.session.question.slice(0, 90) + '…' : task.session.question}”
        </p>
      )}
      {task.chat?.replying && (
        <span className="flex items-center gap-1.5 text-xs text-accent-ink">
          <Pulse />
          Claude is replying…
        </span>
      )}
      {task.status === 'in_progress' && task.session && readOnly &&<span className="text-xs text-muted">Claude is paused · project closed</span>}
      {waiting && task.session && !readOnly && (
        <Button
          variant="primary"
          size="sm"
          className="relative z-10 self-start"
          onClick={() => (task.session?.real && task.session.mode === 'desktop' ? s.openInClaude(task.id) : s.openTask(task.id))}
        >
          <Icon name="chat" size={12} />
          Respond
        </Button>
      )}
      {task.status === 'in_progress' && task.session && !readOnly && (
        <span className="flex items-center gap-1.5 text-xs text-accent-ink">
          <Pulse />
          {task.session.activity} · {ago(task.session.lastActivityAt, s.now)}
        </span>
      )}
      {pr ? <PrBadge pr={pr} /> : branch && task.status !== 'done' ? <BranchTag name={branch} className="self-start" /> : null}
      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <OwnerTag owner={task.owner} />
        {task.priority === 'high' && <span className="rounded-md border border-line-2 px-1.5 text-ink-2">High</span>}
        {task.chat && <Icon name="chat" size={12} className="text-accent-ink" />}
        <span className={cx('ml-auto', task.status !== 'done' && task.due && daysUntil(task.due) < 0 && 'font-medium text-danger')}>
          {task.status === 'done' ? ago(task.updatedAt, s.now) : formatDue(task.due)}
        </span>
      </span>
      {!readOnly && task.status === 'pending' && task.owner === 'claude' && (
        <Button variant="primary" size="sm" className="relative z-10 self-start" onClick={() => s.setDialog({ type: 'run', taskId: task.id })}>
          <Icon name="play" size={12} />
          Run with Claude
        </Button>
      )}
      {!readOnly && pr?.state === 'open' && pr.checks === 'passing' && task.status === 'review' && (
        <Button
          variant="dark"
          size="sm"
          className="relative z-10 self-start"
          onClick={() => {
            s.mergePr(task.projectId!, pr.number)
            s.toast(`Merged #${pr.number} into ${pr.base}. Task moved to Done.`)
          }}
        >
          Merge #{pr.number}
        </Button>
      )}
    </div>
  )
}

/**
 * A card you can drag. Mouse: press anywhere on it and move. Touch: press and hold.
 * Keyboard: focus the grip, Space to pick up, arrow keys to move, Space to drop, Escape to cancel.
 */
function SortableCard({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: task.id, disabled: readOnly })
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition }
  return (
    <div
      ref={setNodeRef}
      style={style}
      data-task-card={task.id}
      onMouseDown={listeners?.onMouseDown as MouseEventHandler | undefined}
      onTouchStart={listeners?.onTouchStart as TouchEventHandler | undefined}
      className={cx('cc-in', isDragging && 'opacity-35')}
    >
      <TaskCardBody
        task={task}
        readOnly={readOnly}
        handle={
          !readOnly && (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              onKeyDown={listeners?.onKeyDown as KeyboardEventHandler | undefined}
              aria-label={`Move “${task.title}”`}
              title="Drag to reorder or move. With the keyboard: Space, then arrow keys."
              className="relative z-10 -mt-1 -mr-1.5 flex size-7 flex-none items-center justify-center rounded-md text-[#B9BECA] hover:bg-app hover:text-ink-2 focus-visible:text-ink-2"
            >
              <Icon name="grip" size={16} strokeWidth={3} />
            </button>
          )
        }
      />
    </div>
  )
}

function Column({ status, tasks, readOnly, active, children }: { status: Status; tasks: Task[]; readOnly: boolean; active: boolean; children?: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: colId(status), disabled: readOnly })
  return (
    <section
      ref={setNodeRef}
      aria-label={`${status} column`}
      className={cx('flex min-h-[560px] flex-col gap-2.5 rounded-[14px] p-3 transition-colors', active ? 'bg-accent-soft ring-2 ring-accent' : 'bg-lane')}
    >
      <div className="flex items-center gap-2 px-1 py-0.5">
        <StatusChip status={status} className={status === 'pending' ? 'bg-[#DADDE3]' : ''} />
        <span className="font-mono text-[13px] text-muted">{tasks.length}</span>
      </div>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        {tasks.map((t) => (
          <SortableCard key={t.id} task={t} readOnly={readOnly} />
        ))}
      </SortableContext>
      {children}
    </section>
  )
}

/**
 * Kanban board with drag and drop. With a `projectId` it shows that project's tasks; without one it
 * shows general tasks (no project), which only use Pending, In progress and Done.
 */
export function Board({ projectId, statuses = STATUS_ORDER }: { projectId?: string; statuses?: Status[] }) {
  const s = useStore()
  const general = !projectId
  const [filter, setFilter] = useState<Filter>('all')
  // While dragging, the board shows this local arrangement; the store is updated once, on drop.
  const [drag, setDrag] = useState<{ id: string; from: Status; columns: Columns } | null>(null)
  // A closed project is read-only until it is reopened.
  const readOnly = !general && !!s.projects.find((p) => p.id === projectId)?.closedAt

  const visible = s.tasks.filter((t) => t.projectId === projectId && (filter === 'all' || t.owner === filter))
  const stored = useMemo(() => {
    const cols = {} as Columns
    for (const st of statuses) cols[st] = visible.filter((t) => t.status === st).sort(byOrder).map((t) => t.id)
    return cols
  }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps
  const columns = drag?.columns ?? stored
  const byId = (id: UniqueIdentifier) => s.tasks.find((t) => t.id === id)
  const columnOf = (cols: Columns, id: UniqueIdentifier): Status | undefined =>
    isColId(id) ? (String(id).slice(4) as Status) : statuses.find((st) => cols[st].includes(String(id)))

  const columnsRef = useRef(columns)
  columnsRef.current = columns
  const lastOverId = useRef<UniqueIdentifier | null>(null)
  const justMoved = useRef(false)
  useEffect(() => {
    // Let the layout settle for a frame after a card changes column before reacting again.
    const id = requestAnimationFrame(() => (justMoved.current = false))
    return () => cancelAnimationFrame(id)
  }, [columns])

  const collisionDetection: CollisionDetection = useCallback((args) => {
    const hits = pointerWithin(args)
    let overId = getFirstCollision(hits.length ? hits : rectIntersection(args), 'id')
    if (overId != null) {
      if (isColId(overId)) {
        // Over a column: aim at the closest card in it, or the column itself when it is empty.
        const ids = columnsRef.current[String(overId).slice(4) as Status]
        if (ids.length) overId = closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => ids.includes(String(c.id))) })[0]?.id ?? overId
      }
      lastOverId.current = overId
      return [{ id: overId }]
    }
    if (justMoved.current) lastOverId.current = args.active.id
    return lastOverId.current ? [{ id: lastOverId.current }] : []
  }, [])

  // Left/Right jump to the neighbouring column at the same height; Up/Down move within the column.
  const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
    const dir = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0
    if (!dir) return sortableKeyboardCoordinates(event, args)
    event.preventDefault()
    const { active, collisionRect, droppableRects } = args.context
    const cur = active ? columnOf(columnsRef.current, active.id) : undefined
    const next = cur && statuses[statuses.indexOf(cur) + dir]
    const box = next && droppableRects.get(colId(next))
    if (!collisionRect || !box) return undefined
    const top = Math.min(Math.max(collisionRect.top, box.top + 44), box.top + box.height - collisionRect.height)
    return { x: box.left + (box.width - collisionRect.width) / 2, y: top }
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  )

  // Moving into another column happens while dragging, so the card makes room where it will land.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return
    setDrag((d) => {
      if (!d) return d
      const from = columnOf(d.columns, active.id)
      const to = columnOf(d.columns, over.id)
      // At most one column change per frame, so a card can never bounce between two columns.
      if (!from || !to || from === to || justMoved.current) return d
      const target = d.columns[to]
      const overIndex = target.indexOf(String(over.id))
      const below = !!active.rect.current.translated && active.rect.current.translated.top > over.rect.top + over.rect.height / 2
      const index = overIndex >= 0 ? overIndex + (below ? 1 : 0) : target.length
      justMoved.current = true
      return {
        ...d,
        columns: {
          ...d.columns,
          [from]: d.columns[from].filter((id) => id !== active.id),
          [to]: [...target.slice(0, index), String(active.id), ...target.slice(index)],
        },
      }
    })
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    lastDragEnd = Date.now()
    const d = drag
    setDrag(null)
    const t = byId(active.id)
    if (!d || !over || !t) return
    const to = columnOf(d.columns, active.id)
    if (!to) return
    let list = d.columns[to]
    // Reordering inside the column the card is now in.
    if (!isColId(over.id) && list.includes(String(over.id))) list = arrayMove(list, list.indexOf(String(active.id)), list.indexOf(String(over.id)))
    const i = list.indexOf(String(active.id))
    const prevId = list[i - 1]
    const nextId = list[i + 1]
    if (to === t.status && stored[to].indexOf(t.id) === i) return
    if (to === 'in_progress' && t.status !== 'in_progress' && t.owner === 'claude' && !t.session) {
      s.setDialog({ type: 'run', taskId: t.id })
      return
    }
    s.placeTask(t.id, to, prevId, nextId)
    if (to !== t.status) s.toast(`Moved “${t.title}” to ${STATUS_LABEL[to]}`)
  }

  const where = (id?: UniqueIdentifier) => {
    if (!id || !drag) return 'nowhere'
    const st = columnOf(drag.columns, id)
    if (!st) return 'nowhere'
    const pos = isColId(id) ? drag.columns[st].length : drag.columns[st].indexOf(String(id)) + 1
    return `position ${pos} of ${drag.columns[st].length} in ${STATUS_LABEL[st]}`
  }
  const name = (id: UniqueIdentifier) => `“${byId(id)?.title ?? 'task'}”`
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}. Arrow keys move it, Space drops it, Escape cancels.`,
    onDragOver: ({ active, over }) => `${name(active.id)} is at ${where(over?.id)}.`,
    onDragEnd: ({ active, over }) => (over ? `Dropped ${name(active.id)} at ${where(over.id)}.` : `Dropped ${name(active.id)}.`),
    onDragCancel: ({ active }) => `Cancelled. ${name(active.id)} is back where it was.`,
  }

  const activeTask = drag ? byId(drag.id) : undefined

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {!general && (
          <Segmented
            pill
            label="Filter by owner"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All tasks' },
              { value: 'claude', label: 'Claude' },
              { value: 'you', label: 'Me' },
            ]}
          />
        )}
        <span className="ml-auto text-xs text-muted">
          {readOnly ? 'Read-only while the project is closed' : general ? 'Drag cards to reorder or move them' : 'Drag cards to reorder or move them · Claude tasks also move on their own'}
        </span>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        accessibility={{ announcements, screenReaderInstructions: { draggable: 'To move a task, press Space. Arrow keys move it within and between columns. Press Space again to drop it, or Escape to cancel.' } }}
        onDragStart={({ active }) => {
          const from = columnOf(stored, active.id)
          if (from) setDrag({ id: String(active.id), from, columns: stored })
        }}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          lastDragEnd = Date.now()
          setDrag(null)
        }}
      >
        <div className="overflow-x-auto pb-2">
          <div className="grid items-start gap-3.5" style={{ gridTemplateColumns: `repeat(${statuses.length}, minmax(240px, 1fr))` }}>
            {statuses.map((st) => (
              <Column
                key={st}
                status={st}
                tasks={columns[st].map((id) => byId(id)).filter((t): t is Task => !!t)}
                readOnly={readOnly}
                active={!!drag && drag.from !== st && columns[st].includes(drag.id)}
              >
                {st === 'pending' && !readOnly && (
                  <button
                    type="button"
                    onClick={() => s.setDialog({ type: 'addTask', preset: general ? { general: true } : { projectId } })}
                    className="flex min-h-11 items-center gap-1.5 rounded-[10px] px-2 text-left text-sm text-ink-2 hover:bg-white/60 cursor-pointer"
                  >
                    <Icon name="plus" size={14} />
                    Add task
                  </button>
                )}
              </Column>
            ))}
          </div>
        </div>
        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
          {activeTask && (
            <div className="rotate-[1.5deg] cursor-grabbing shadow-[0_12px_32px_rgba(21,23,28,0.22)] rounded-[10px]">
              <TaskCardBody task={activeTask} readOnly={false} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </>
  )
}

export function ProjectBoard({ projectId, tab = 'board' }: { projectId: string; tab?: ProjectTab }) {
  const s = useStore()
  const project = s.projects.find((p) => p.id === projectId)
  if (!project) return <p className="p-8">This project no longer exists.</p>
  const g = s.git[projectId]
  const openPrs = g?.prs.filter((p) => p.state === 'open') ?? []
  const setTab = (t: ProjectTab) => s.setView({ name: 'project', projectId, tab: t })
  const tabs: { id: ProjectTab; label: string; count?: number }[] = [
    { id: 'board', label: 'Board' },
    { id: 'code', label: g?.isRepo ? 'Code' : 'Code', count: g?.isRepo ? openPrs.length : undefined },
    { id: 'context', label: 'Context' },
  ]

  return (
    <div className="flex flex-col gap-5 px-4 py-6 sm:px-8 sm:py-7">
      <header className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1.5">
          <div className="text-[13px] text-muted">
            <button type="button" className="text-accent hover:underline cursor-pointer" onClick={() => s.setView({ name: 'home' })}>
              Home
            </button>{' '}
            / Projects
          </div>
          <h1 className="m-0 flex items-center gap-2.5 text-[26px] font-bold tracking-tight">
            <Dot color={project.color} size={14} />
            {project.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {project.folder ? (
              <button type="button" onClick={() => s.toast(`Opening ${project.folder} in Explorer`, 'info')} title="Open folder" className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[13px] text-muted hover:text-ink cursor-pointer">
                <Icon name="folder" size={13} />
                <span className="truncate">{project.folder}</span>
              </button>
            ) : (
              <button type="button" onClick={() => setTab('context')} className="text-[13px] font-semibold text-accent hover:underline cursor-pointer">
                Choose a folder for this project
              </button>
            )}
            {project.folder && (
              <button
                type="button"
                onClick={() => setTab('context')}
                title={project.claudeMd !== undefined ? 'Edit the instructions Claude reads in this project' : 'Add instructions for Claude in this project'}
                className="inline-flex items-center gap-1 rounded-md border border-line-2 px-1.5 py-0.5 font-mono text-xs text-ink-2 hover:border-accent hover:text-accent cursor-pointer"
              >
                {project.claudeMd !== undefined ? 'CLAUDE.md' : '+ CLAUDE.md'}
              </button>
            )}
            {g?.isRepo && (
              <>
                <BranchTag name={g.currentBranch} />
                {g.dirtyFiles > 0 && <span className="text-xs text-muted">{g.dirtyFiles} uncommitted {g.dirtyFiles === 1 ? 'change' : 'changes'}</span>}
                {g.remote && <span className="font-mono text-xs text-muted">{g.remote}</span>}
              </>
            )}
            {g && !g.isRepo && <span className="text-xs text-muted">Plain folder, no Git</span>}
          </div>
        </div>
        {project.closedAt ? null : (
          <div className="flex flex-wrap items-center gap-2">
            <QuickActions projectId={projectId} />
            <CloseProjectButton projectId={projectId} />
          </div>
        )}
      </header>

      {project.closedAt && (
        <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line-2 bg-surface px-4 py-3">
          <span className="min-w-0 flex-[1_1_320px] text-sm text-ink-2">
            <b className="text-ink">Closed {new Date(project.closedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.</b> Hidden from the sidebar, Home and Due dates. Claude sessions here are paused.
          </span>
          <Button
            variant="primary"
            onClick={() => {
              s.reopenProject(projectId)
              s.toast(`Reopened ${project.name}`)
            }}
          >
            Reopen project
          </Button>
        </div>
      )}

      <div role="tablist" aria-label="Project sections" className="flex gap-1 border-b border-line">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cx('-mb-px flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm cursor-pointer', tab === t.id ? 'border-accent font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink')}
          >
            {t.label}
            {t.count ? <span className="rounded-full bg-accent-soft px-1.5 text-xs font-semibold text-accent-ink">{t.count}</span> : null}
          </button>
        ))}
      </div>

      {tab === 'board' && <Board projectId={projectId} />}
      {tab === 'code' && <ProjectCode projectId={projectId} />}
      {tab === 'context' && <ProjectContext projectId={projectId} />}
    </div>
  )
}
