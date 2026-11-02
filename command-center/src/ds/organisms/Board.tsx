import type { ReactNode } from 'react'
import { cx, type Status } from '../model'
import { TaskCard, type TaskCardProps } from '../molecules/TaskCard'
import { BoardColumn } from './BoardColumn'
import { moveItems } from './moveItems'

export interface BoardLane {
  status: Status
  tasks: TaskCardProps[]
  olderCount?: number
  olderOpen?: boolean
  onShowOlder?: () => void
  dropTarget?: boolean
}

export interface BoardProps {
  columns: BoardLane[]
  onOpenTask?: (task: TaskCardProps) => void
  onTaskAction?: (task: TaskCardProps) => void
  /** Move menu target: lane status and index (0 = top). */
  onMove?: (task: TaskCardProps, status: Status, index: number) => void
  onAdd?: () => void
  addLabel?: string
  /** Shown in an empty Pending lane instead of its Add task row. */
  empty?: ReactNode
  loading?: boolean
  readOnly?: boolean
  className?: string
}

/**
 * The kanban: one lane per status in the order given, never hidden when empty. The board scrolls sideways;
 * lanes never scroll on their own. Drag and drop belongs to the app's drag layer (T06.02); with `onMove`
 * every card's grip opens a Move menu (Q-049).
 */
export function Board({ columns, onOpenTask, onTaskAction, onMove, onAdd, addLabel, empty, loading, readOnly, className }: BoardProps) {
  return (
    <div className={cx('cc-board', className)}>
      {columns.map((lane) => {
        const pending = lane.status === 'pending'
        return (
          <BoardColumn
            key={lane.status}
            status={lane.status}
            readOnly={readOnly}
            loading={loading}
            addable={!readOnly && pending}
            onAdd={pending ? onAdd : undefined}
            addLabel={addLabel}
            empty={pending ? empty : null}
            olderCount={lane.olderCount}
            olderOpen={lane.olderOpen}
            onShowOlder={lane.onShowOlder}
            dropTarget={lane.dropTarget}
          >
            {lane.tasks.map((task, i) => (
              <TaskCard
                {...task}
                key={task.id ?? i}
                status={lane.status}
                readOnly={readOnly || task.readOnly}
                onOpen={onOpenTask ? () => onOpenTask(task) : task.onOpen}
                onAction={onTaskAction ? () => onTaskAction(task) : task.onAction}
                moveMenu={!readOnly && onMove ? moveItems(onMove, columns, lane, task, i) : task.moveMenu}
              />
            ))}
          </BoardColumn>
        )
      })}
    </div>
  )
}
