import { STATUS_LABEL, type Status } from '../model'
import type { MenuItem } from '../molecules/Menu'
import type { TaskCardProps } from '../molecules/TaskCard'
import type { BoardLane, BoardProps } from './Board'

/** Q-049: the grip's Move menu, the single-pointer alternative to dragging (WCAG 2.5.7). */
export function moveItems(onMove: NonNullable<BoardProps['onMove']>, lanes: BoardLane[], lane: BoardLane, task: TaskCardProps, i: number): MenuItem[] {
  const last = lane.tasks.length - 1
  const go = (status: Status, index: number) => () => onMove(task, status, index)
  return [
    { label: 'Move to top', disabled: i === 0, onSelect: go(lane.status, 0) },
    { label: 'Move up', disabled: i === 0, onSelect: go(lane.status, i - 1) },
    { label: 'Move down', disabled: i === last, onSelect: go(lane.status, i + 1) },
    { label: 'Move to bottom', disabled: i === last, onSelect: go(lane.status, last) },
    { separator: true },
    { heading: 'Move to' },
    ...lanes.filter((o) => o.status !== lane.status).map((o): MenuItem => ({ label: STATUS_LABEL[o.status], onSelect: go(o.status, 0) })),
  ]
}
