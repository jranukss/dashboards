import type { KeyboardEventHandler } from 'react'
import { cx, isStatus, STATUS_LABEL, statusColor, type ProjectColor, type Status } from '../model'
import { Button } from '../atoms/Button'
import { ColorDot } from '../atoms/ColorDot'
import { Icon } from '../atoms/Icon'
import { LiveDot } from '../atoms/LiveDot'
import { Skeleton } from '../atoms/Skeleton'
import { Tag } from '../atoms/Tag'
import type { IconName } from '../icons'
import { Menu, type MenuItem } from './Menu'

export type Priority = 'none' | 'low' | 'medium' | 'high'

export interface TaskCardProps {
  id?: string
  title: string
  status?: Status
  /** Shows the Claude tag. */
  claude?: boolean
  /** The live line: what Claude is doing, or what is pending. */
  live?: string
  liveTone?: 'progress' | 'waiting' | 'idle' | 'error'
  /** Pulse 3 times, only for a state change seen while the page is open (Q-048, Q-051). */
  livePulse?: boolean
  /** The question Claude is waiting on. */
  question?: string
  /** None means no project dot (a project's own board). */
  project?: { name: string; color?: ProjectColor | (string & {}) }
  due?: string
  dueState?: 'late' | 'today'
  /** "2 d late"; shown after the date when `dueState` is late. */
  dueLate?: string
  priority?: Priority
  action?: 'start' | 'open' | 'respond' | 'retry'
  actionLoading?: boolean
  /** Click on the title button, whose hit area covers the card. */
  onOpen?: () => void
  onAction?: () => void
  /** Space on the grip starts a keyboard drag (Q-049); the drag layer (T06.02) attaches here. */
  onGripKeyDown?: KeyboardEventHandler
  /** Q-049 (decided D): clicking the grip, or Enter on it, opens these move actions; Space still starts a keyboard drag. */
  moveMenu?: MenuItem[]
  moveMenuOpen?: boolean
  /** No grip, no action, `surface-2` (archived boards). */
  readOnly?: boolean
  dragging?: boolean
  loading?: boolean
  className?: string
}

const ACTIONS: Record<NonNullable<TaskCardProps['action']>, { label: string; icon: IconName; variant: 'primary' | 'secondary' }> = {
  start: { label: 'Start in Claude', icon: 'play', variant: 'secondary' },
  open: { label: 'Open conversation', icon: 'chat', variant: 'secondary' },
  respond: { label: 'Respond', icon: 'chat', variant: 'primary' },
  retry: { label: 'Try again', icon: 'refresh', variant: 'secondary' },
}

/** Claude's marker for "I need input" (R-CL-23) is for the app, not for Juan to read. */
const withoutMarker = (text: string) => text.replace(/\[NEEDS INPUT\]/g, '').trim()

const PRIORITY_WORD: Record<Exclude<Priority, 'none'>, string> = { low: 'Low', medium: 'Medium', high: 'High' }
const PRIORITY_BARS: Record<Exclude<Priority, 'none'>, number> = { low: 1, medium: 2, high: 3 }

/** Three bars; the level is the name, so it is never colour or height alone. */
function PriorityMark({ level }: { level: Exclude<Priority, 'none'> }) {
  const name = `${PRIORITY_WORD[level]} priority`
  return (
    <span className="cc-prio" role="img" aria-label={name} title={name}>
      {[1, 2, 3].map((n) => (
        <i key={n} className={PRIORITY_BARS[level] >= n ? 'on' : ''} />
      ))}
    </span>
  )
}

/**
 * A task on a board. The title is a button whose hit area covers the card (click opens the drawer); the grip
 * and the action sit above it, so Tab goes title, grip, action. The title button's name carries what the
 * layout shows: "‹title›, ‹status›, due ‹date›[, late], ‹priority›". It starts with the visible title (TR-005).
 * Drag itself belongs to the drag layer (T06.02): the grip only reports Space through `onGripKeyDown`.
 */
export function TaskCard({
  title, status, claude, live, liveTone, livePulse, question, project, due, dueState, dueLate, priority,
  action, actionLoading, onOpen, onAction, onGripKeyDown, moveMenu, moveMenuOpen, readOnly, dragging, loading, className,
}: TaskCardProps) {
  if (loading) {
    return (
      <article className={cx('cc-task', 'cc-task--loading', className)} aria-busy="true">
        <Skeleton lines={2} height={12} />
        <Skeleton width="40%" height={10} />
      </article>
    )
  }
  const s: Status = status && isStatus(status) ? status : 'pending'
  const a = action ? ACTIONS[action] : undefined
  const tone = liveTone ?? (s === 'waiting' ? 'waiting' : 'progress')
  const late = dueState === 'late'
  const dueText = due ? (late && dueLate ? `${due} · ${dueLate}` : due) : null
  const level = priority && priority !== 'none' ? priority : null
  const openName = [title, STATUS_LABEL[s], due ? `due ${due}${late ? ', late' : ''}` : null, level ? `${PRIORITY_WORD[level]} priority` : null]
    .filter(Boolean)
    .join(', ')
  const moveName = `Move ${title}`
  const asked = question === undefined ? '' : withoutMarker(question)

  return (
    <article className={cx('cc-task', readOnly && 'cc-task--readonly', dragging && 'cc-task--dragging', className)}>
      <span className="cc-task__rail" aria-hidden="true" style={{ background: statusColor(s) }} />
      <div className="cc-task__top">
        <h3 className="cc-task__title body-strong">
          <button type="button" className="cc-task__open cc-focus" onClick={onOpen} aria-label={openName}>
            <span className="cc-task__titletext" title={title}>{title}</span>
          </button>
        </h3>
        {readOnly ? null : moveMenu ? (
          <Menu
            icon="grip"
            label={moveName}
            triggerTitle="Drag to move, or click for options"
            triggerRole="draggable"
            variant="ghost"
            size="sm"
            align="end"
            items={moveMenu}
            defaultOpen={moveMenuOpen}
            className="cc-task__gripmenu"
            triggerClassName="cc-task__grip"
            onTriggerKeyDown={(e) => {
              if (e.key === ' ') {
                // The handler goes first: dnd-kit ignores a key whose default is already prevented, so the keyboard drag would never start.
                onGripKeyDown?.(e)
                e.preventDefault()
              }
            }}
          />
        ) : (
          <button type="button" className="cc-task__grip cc-focus" aria-label={moveName} aria-roledescription="draggable" title="Drag to move, or press Space" onKeyDown={onGripKeyDown}>
            <Icon name="grip" size={16} />
          </button>
        )}
      </div>
      {live ? (
        <span className={cx('cc-task__live', 'caption', `cc-task__live--${tone}`)}>
          {tone === 'error' ? <Icon name="alert" size={12} /> : tone === 'idle' ? <Icon name="clock" size={12} /> : <LiveDot tone={tone} pulse={livePulse} />}
          {live}
        </span>
      ) : null}
      {asked ? <p className="cc-task__question small" title={asked}><span className="cc-task__questiontext">{asked}</span></p> : null}
      <div className="cc-task__meta caption">
        {claude ? <Tag tone="claude">Claude</Tag> : null}
        {project ? (
          <span className="cc-task__project">
            <ColorDot color={project.color} size={8} />
            {project.name}
          </span>
        ) : null}
        {dueText ? (
          <span className={cx('cc-task__due', late && 'cc-task__due--late')}>
            <Icon name={late ? 'alert' : 'clock'} size={12} />
            {dueText}
          </span>
        ) : null}
        {level ? <PriorityMark level={level} /> : null}
      </div>
      {a && !readOnly ? (
        <div className="cc-task__actions">
          <Button size="sm" variant={a.variant} icon={a.icon} loading={actionLoading} onClick={onAction} aria-label={`${a.label}: ${title}`}>
            {a.label}
          </Button>
        </div>
      ) : null}
    </article>
  )
}
