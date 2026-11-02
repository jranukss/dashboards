import { Children, type ReactNode } from 'react'
import { cx, isStatus, STATUS_LABEL, type Status } from '../model'
import { Icon } from '../atoms/Icon'
import { StatusBadge } from '../atoms/StatusBadge'
import { TaskCard } from '../molecules/TaskCard'

export interface BoardColumnProps {
  status: Status
  /** Defaults to the number of children. */
  count?: number
  children?: ReactNode
  /** Shows the Add task row (Pending only, not read-only). */
  addable?: boolean
  onAdd?: () => void
  /** The Add task button's accessible name: "Add task to Playground". */
  addLabel?: string
  /** Replaces the Add task row while the lane has no cards (the board's EmptyState, CR-011). */
  empty?: ReactNode
  /** Done lane: the older tasks behind "Show older (N)" (Q-005). */
  olderCount?: number
  olderOpen?: boolean
  onShowOlder?: () => void
  /** A card is over this lane. */
  dropTarget?: boolean
  loading?: boolean
  /** Archived: no Add task, and an empty lane says "Nothing here". */
  readOnly?: boolean
  className?: string
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/**
 * One status lane. It is a section named "‹status›, N tasks" ("‹status›, loading" with no count while loading, TR-012); it never scrolls on its own and is never hidden
 * when empty. While `empty` shows, or while the lane loads (BUG-039), the lane's own Add task row is hidden (CR-011).
 */
export function BoardColumn({
  status, count: given, children, addable, onAdd, addLabel, empty, olderCount, olderOpen, onShowOlder, dropTarget, loading, readOnly, className,
}: BoardColumnProps) {
  const s: Status = isStatus(status) ? status : 'pending'
  const count = given ?? Children.count(children)
  const showEmpty = !loading && count === 0 && Boolean(empty) && !readOnly
  return (
    <section className={cx('cc-lane', dropTarget && 'cc-lane--target', className)} aria-label={`${STATUS_LABEL[s]}, ${loading ? 'loading' : `${count} ${count === 1 ? 'task' : 'tasks'}`}`}>
      <div className="cc-lane__head">
        <StatusBadge status={s} />
        {loading ? null : <span className="cc-lane__count mono-sm" aria-hidden="true">{pad2(count)}</span>}
      </div>
      {loading ? (
        <>
          <TaskCard loading title="" />
          <TaskCard loading title="" />
        </>
      ) : (
        children
      )}
      {showEmpty ? empty : null}
      {!loading && count === 0 && readOnly ? <p className="cc-lane__empty caption">Nothing here</p> : null}
      {olderCount ? (
        <button type="button" className="cc-lane__older cc-focus" onClick={onShowOlder} aria-expanded={olderOpen ? 'true' : 'false'}>
          <Icon name={olderOpen ? 'chevronDown' : 'chevron'} size={14} />
          {olderOpen ? 'Hide older' : 'Show older'} ({olderCount})
        </button>
      ) : null}
      {!loading && !readOnly && !showEmpty && (onAdd || addable) ? (
        <button type="button" className="cc-lane__add cc-focus" onClick={onAdd} aria-label={addLabel || 'Add task'}>
          <Icon name="plus" size={14} />
          Add task
        </button>
      ) : null}
    </section>
  )
}
