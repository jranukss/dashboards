import type { Status } from '../../../shared/model.ts'

/** The task ids of every lane, top to bottom, as the board shows them while a card is being dragged. */
export type Layout = Partial<Record<Status, readonly string[]>>

/** Droppable id of a lane (a card's droppable id is its task id). */
export const laneDropId = (status: Status) => `lane:${status}`
export const isLaneDropId = (id: unknown): id is `lane:${Status}` => typeof id === 'string' && id.startsWith('lane:')
export const laneOfDropId = (id: `lane:${Status}`) => id.slice(5) as Status

/** The lane a task is shown in. */
export function laneOf(layout: Layout, id: string): Status | undefined {
  return (Object.keys(layout) as Status[]).find((status) => layout[status]?.includes(id))
}

/** Where a task sits: its lane, its 1-based position and how many cards the lane has. */
export function positionOf(layout: Layout, id: string): { status: Status; position: number; total: number } | undefined {
  const status = laneOf(layout, id)
  const lane = status && layout[status]
  return status && lane ? { status, position: lane.indexOf(id) + 1, total: lane.length } : undefined
}

/**
 * Where a dragged card goes when the pointer (or the keyboard's box) is over `overId`: a lane (its end) or
 * another card. In another lane it goes above that card, or below it when `below` (the slot the user chose,
 * R-TASK-5a). Inside its own lane it takes that card's place, unless `byCentre` (a pointer): then it too goes
 * above or below that card by `below`, so the card the pointer is over cannot undo the slot chosen (BUG-062).
 * Returns `layout` itself when nothing changes.
 */
export function moveInLayout(layout: Layout, id: string, overId: string, below: boolean, byCentre = false): Layout {
  const from = laneOf(layout, id)
  if (!from || overId === id) return layout
  const lane = isLaneDropId(overId) ? laneOfDropId(overId) : laneOf(layout, overId)
  const target = lane && layout[lane]
  if (!lane || !target) return layout
  if (isLaneDropId(overId)) {
    if (lane === from && target[target.length - 1] === id) return layout
    return { ...layout, [from]: layout[from]!.filter((t) => t !== id), [lane]: [...target.filter((t) => t !== id), id] }
  }
  const at = target.indexOf(overId)
  if (lane === from && byCentre) {
    const next = target.filter((t) => t !== id)
    next.splice(next.indexOf(overId) + (below ? 1 : 0), 0, id)
    return next.every((t, i) => t === target[i]) ? layout : { ...layout, [lane]: next }
  }
  if (lane === from) {
    // Like arrayMove: the card takes the other card's index, so it ends up above it going up and below it going down.
    const next = target.filter((t) => t !== id)
    next.splice(at, 0, id)
    return { ...layout, [lane]: next }
  }
  const index = at + (below ? 1 : 0)
  return { ...layout, [from]: layout[from]!.filter((t) => t !== id), [lane]: [...target.slice(0, index), id, ...target.slice(index)] }
}

/** The neighbour a `task.place` names: the task it lands directly above, or else the one directly below. */
export interface Neighbours {
  beforeId?: string
  afterId?: string
}

/**
 * The neighbours of the dragged card among all the tasks of its new lane as they are now (`lane`, top to bottom,
 * including the older Done tasks the board hides, R-TASK-5e), for the slot it has in `shown` (R-TASK-5a, b).
 * A neighbour that has left the lane since the drag began is skipped. At the end of what is shown, the card
 * lands between the last shown card and the hidden task right below it.
 */
export function neighbours(lane: readonly string[], shown: readonly string[], id: string): Neighbours {
  const live = new Set(lane)
  const rest = lane.filter((t) => t !== id)
  const at = shown.indexOf(id)
  const after = shown.slice(at + 1).find((t) => live.has(t))
  if (after) return { beforeId: after }
  const before = shown.slice(0, at).reverse().find((t) => live.has(t))
  if (!before) return {}
  const below = rest[rest.indexOf(before) + 1]
  return below ? { beforeId: below } : { afterId: before }
}
