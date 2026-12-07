import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEventHandler, MouseEventHandler, ReactNode, TouchEventHandler } from 'react'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, getFirstCollision, closestCenter, pointerWithin, rectIntersection, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core'
import type { Announcements, ClientRect, CollisionDetection, DroppableContainer, DragEndEvent, DragOverEvent, DragStartEvent, KeyboardCoordinateGetter } from '@dnd-kit/core'
import { SortableContext, useSortable } from '@dnd-kit/sortable'
import type { SortingStrategy } from '@dnd-kit/sortable'
import type { Status } from '../../../shared/model.ts'
import { STATUS_LABEL } from '../../../shared/status.ts'
import { cache } from '../../data/cache.ts'
import type { LaneScope } from '../../data/cache.ts'
import { send } from '../../data/commands.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { cx } from '../../ds/model'
import { TaskCard } from '../../ds/molecules/TaskCard'
import type { TaskCardProps } from '../../ds/molecules/TaskCard'
import type { MenuItem } from '../../ds/molecules/Menu'
import { moveItems } from '../../ds/organisms/moveItems'
import type { BoardLane, BoardProps } from '../../ds/organisms/Board'
import { BoardColumn } from '../../ds/organisms/BoardColumn'
import { isLaneDropId, laneDropId, laneOf, laneOfDropId, moveInLayout, neighbours, positionOf } from './placement.ts'
import type { Layout } from './placement.ts'
import { centredTop, neighbourInLane } from './keyboardStep.ts'

export interface DragBoardProps extends Pick<BoardProps, 'onOpenTask' | 'onTaskAction' | 'onAdd' | 'addLabel' | 'empty' | 'loading' | 'readOnly' | 'className'> {
  /** Whose tasks the lanes hold: a drop is placed among every task of the lane, the hidden older Done ones too. */
  scope: LaneScope
  /** The lanes as `Board` takes them. Every card needs an `id`; a card with none cannot be dragged and is left out. */
  columns: BoardLane[]
  /** A drop saved in another lane (the page shows the "Moved “‹task›” to ‹status›" toast). */
  onMoved?: (task: TaskCardProps, status: Status) => void
}

/** What a drag in progress holds. `layout` is the arrangement the board shows until the drop. */
interface Drag {
  id: string
  from: Status
  /** Index in `from` when the card was picked up. */
  index: number
  /** The lanes as they were at pick-up: what dropping over nothing goes back to. */
  start: Layout
  layout: Layout
}

/** Cards do not slide aside: the layout itself moves, one step at a time, and the dragged card's slot is its placeholder. */
const noShift: SortingStrategy = () => null

/**
 * Only the page (up and down) and the board (sideways) scroll while a card is held, never a lane or a card. The page
 * scrolls from the pointer's place, not the card's: the overlay of a tall card can hang below the window while the
 * pointer is well inside it, and scrolling for that shifts every measured slot (the drop then finds nothing).
 */
const scrollsSideways = (el: Element) => el.scrollWidth > el.clientWidth
const canScroll = (el: Element) => el === document.scrollingElement || scrollsSideways(el)

/**
 * How deep an autoscroll band is at most, from the edge of the scrolling area (BUG-042). dnd-kit's default is 20 percent
 * of the area on each side, which at 1400 px covers a whole lane and sent a slow drop on the last visible lane to the next one.
 */
const EDGE_BAND_PX = 64

/** dnd-kit takes the band as a fraction of the scrolling area: the board's width sideways, the window's height up and down. */
const bandsFor = (boardWidth: number, windowHeight: number) => ({
  x: Math.min(0.2, EDGE_BAND_PX / Math.max(boardWidth, 1)),
  y: Math.min(0.2, EDGE_BAND_PX / Math.max(windowHeight, 1)),
})

const clientRect = (el: Element): ClientRect => {
  const { top, left, right, bottom, width, height } = el.getBoundingClientRect()
  return { top, left, right, bottom, width, height }
}

const DRAG_INSTRUCTIONS = 'To move a task, focus its grip and press Space. Arrow keys move it within and between lanes. Press Space again to drop it, or Escape to cancel.'

const layoutOf = (columns: BoardLane[]): Layout =>
  Object.fromEntries(columns.map((lane) => [lane.status, lane.tasks.flatMap((t) => (t.id === undefined ? [] : [t.id]))]))

const listenerOf = <T,>(listeners: Record<string, unknown> | undefined, name: string) => listeners?.[name] as T | undefined

const gripTitles = new WeakMap<HTMLElement, string>()
/** The one hidden sentence that describes every grip and saving action while the server is unreachable. */
const REASON_ID = 'cc-board-cannot-save'

/** Sets an attribute (null removes it) only when it differs: a write of the same value is still a DOM mutation, and every render runs the effect below. */
function setAttr(el: HTMLElement, name: string, value: string | null) {
  if (el.getAttribute(name) === value) return
  if (value === null) el.removeAttribute(name)
  else el.setAttribute(name, value)
}

/** One card: a wrapper the sensors listen on around the design system's TaskCard. */
function SortableCard({ task, status, readOnly, canSave, moveMenu, refocus, onOpenTask, onTaskAction }: {
  task: TaskCardProps
  status: Status
  readOnly?: boolean
  canSave: boolean
  /** The grip's Move menu: Board's items for this card (Q-049). */
  moveMenu?: MenuItem[]
  /** The Move menu just moved this card: its grip takes focus back (the move re-orders or re-mounts the card, which drops focus). */
  refocus?: boolean
  onOpenTask?: DragBoardProps['onOpenTask']
  onTaskAction?: DragBoardProps['onTaskAction']
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, isDragging } = useSortable({ id: task.id!, disabled: readOnly })
  const node = useRef<HTMLDivElement | null>(null)
  const ref = useCallback((el: HTMLDivElement | null) => {
    node.current = el
    setNodeRef(el)
  }, [setNodeRef])
  const draggable = !readOnly && canSave
  // Start in Claude, Try again and Respond save to the task: unreachable, they stay focusable but do nothing (TR-024). The card has no props for it.
  const savesTask = !canSave && (task.action === 'start' || task.action === 'retry' || task.action === 'respond')

  // TaskCard fixes the grip's `title` and accepts no ref, so the grip is found in its wrapper (the sensors need it as the keyboard handle).
  useLayoutEffect(() => {
    const grip = node.current?.querySelector<HTMLElement>('.cc-task__grip')
    setActivatorNodeRef(grip ?? null)
    if (!grip) return
    if (!gripTitles.has(grip)) gripTitles.set(grip, grip.title)
    setAttr(grip, 'title', canSave ? gripTitles.get(grip)! : CANNOT_SAVE_REASON)
    if (draggable) setAttr(grip, 'aria-describedby', attributes['aria-describedby'])
    else setAttr(grip, 'aria-describedby', !canSave && !readOnly ? REASON_ID : null)

    const action = node.current?.querySelector<HTMLButtonElement>('.cc-task__actions button')
    if (!action) return
    if (savesTask) {
      setAttr(action, 'aria-disabled', 'true')
      setAttr(action, 'aria-describedby', REASON_ID)
      setAttr(action, 'title', CANNOT_SAVE_REASON)
    } else if (action.title === CANNOT_SAVE_REASON) {
      setAttr(action, 'aria-disabled', null)
      setAttr(action, 'aria-describedby', null)
      setAttr(action, 'title', null)
    }
  })

  useEffect(() => {
    if (refocus) node.current?.querySelector<HTMLElement>('.cc-task__grip')?.focus()
  }, [refocus])

  // The Move menu is drawn in a portal, but React events still bubble through the card.
  const inMenu = (el: EventTarget) => el instanceof Element && el.closest('[role="menu"]') !== null
  // The page's <main> takes focus (tabindex -1) when a click lands on bare page, like the body does.
  const barePage = (el: EventTarget | null) => el === null || (el instanceof Element && el.tagName === 'MAIN')
  const returnFocusToGrip = (event: FocusEvent<HTMLDivElement>) => {
    // A click on bare page closes the menu and would leave focus there; it goes back to the grip (flows/move-task.md).
    if (!barePage(event.relatedTarget) || !inMenu(event.target)) return
    setTimeout(() => {
      if (barePage(document.activeElement) || document.activeElement === document.body) node.current?.querySelector<HTMLElement>('.cc-task__grip')?.focus()
    })
  }

  return (
    <div
      ref={ref}
      data-task-id={task.id}
      // A filter, not `opacity`: the dimmed slot is a placeholder, not content, and axe would count opacity against the text's contrast.
      className={cx(isDragging && '[filter:opacity(.45)]')}
      onMouseDown={draggable ? listenerOf<MouseEventHandler>(listeners, 'onMouseDown') : undefined}
      onTouchStart={draggable ? listenerOf<TouchEventHandler>(listeners, 'onTouchStart') : undefined}
      // Tab closes the menu and leaves focus on the grip (the Menu puts it there); the key must not carry it on to the next control.
      onKeyDown={(event) => {
        if (event.key === 'Tab' && inMenu(event.target)) event.preventDefault()
      }}
      // While this card is carried, the arrows belong to the drag: the grip's Move menu would open on ArrowUp / ArrowDown (BUG-086). dnd-kit's sensor does not look at a prevented default.
      onKeyDownCapture={(event) => {
        if (isDragging && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) event.preventDefault()
      }}
      onBlur={returnFocusToGrip}
    >
      <TaskCard
        {...task}
        status={status}
        readOnly={readOnly || task.readOnly}
        onOpen={onOpenTask ? () => onOpenTask(task) : task.onOpen}
        onAction={savesTask ? undefined : onTaskAction ? () => onTaskAction(task) : task.onAction}
        onGripKeyDown={draggable ? listenerOf<KeyboardEventHandler>(listeners, 'onKeyDown') : undefined}
        moveMenu={readOnly ? undefined : moveMenu}
      />
    </div>
  )
}

/** The lane's droppable is its `<section>`, which the design system renders without a ref. */
function DropLane({ status, disabled, children }: { status: Status; disabled?: boolean; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: laneDropId(status), disabled })
  const ref = useCallback((el: HTMLElement | null) => setNodeRef((el?.firstElementChild as HTMLElement | null) ?? null), [setNodeRef])
  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  )
}

/**
 * The board with drag and drop (R-TASK-4, R-TASK-5; hard requirement). It lays out the design system's
 * BoardColumn and TaskCard itself, because the Board renders its cards without a place for the sensors; it
 * follows the Board's rules (architecture §6): the lane sets a card's `status`, and the board-level
 * `onOpenTask` and `onTaskAction` win over a card's own.
 *
 * Mouse: press and move 5 px. Touch: hold 200 ms. Keyboard: Space on the grip, arrows, Space, Escape.
 * While a card is held the lanes keep the arrangement they had at pick-up (a card Claude moved meanwhile
 * jumps after the drop), and the drop is saved as one `task.place` from the lane's live data.
 */
export function DragBoard({ scope, columns, onOpenTask, onTaskAction, onMoved, onAdd, addLabel, empty, loading, readOnly, className }: DragBoardProps) {
  const canSave = useCanSave()
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const props = useRef({ columns, scope, onMoved })
  useLayoutEffect(() => {
    props.current = { columns, scope, onMoved }
  })
  // The collision that last put the card over something, and whether the card changed lane within this frame.
  const lastOver = useRef<string | null>(null)
  const hopped = useRef(false)
  // What the live region said last while the card moved, and what it says when the drag ends (the handlers run before the announcements).
  const spoken = useRef({ over: '', end: '' })

  // Where the pointer is while a card is held (null for the keyboard), and where it was at pick-up.
  const pointerY = useRef<number | null>(null)
  const pointerX = useRef<number | null>(null)
  const origin = useRef<{ x: number; y: number } | null>(null)
  // The card the held one is over. dnd-kit reports a change of card only, so moving within it is followed from the pointer.
  const overNow = useRef<{ id: string | number; rect: { top: number; height: number } } | null>(null)
  // The droppables of the latest collision pass: their rectangles are read live, because dnd-kit's are measured at pick-up.
  const droppables = useRef<DroppableContainer[]>([])
  const liveRect = (id: string | number) => {
    const node = droppables.current.find((c) => c.id === id)?.node.current
    return node ? clientRect(node) : undefined
  }

  const board = useRef<HTMLDivElement | null>(null)
  // The card the Move menu just moved, whose grip takes focus once the board shows it in its place, and what the live region says about it.
  const [refocus, setRefocus] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  // Menu items have no `title` of their own, and a disabled one must say why (CR04.03-01): set it on the open menus' items.
  useEffect(() => {
    const apply = () => {
      for (const grip of board.current?.querySelectorAll('.cc-task__grip[aria-expanded="true"]') ?? []) {
        const items = document.getElementById(grip.getAttribute('aria-controls') ?? '')?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
        for (const item of items) {
          if (!canSave) item.title = CANNOT_SAVE_REASON
          else if (item.title === CANNOT_SAVE_REASON) item.removeAttribute('title')
        }
      }
    }
    apply()
    if (canSave) return
    const watch = new MutationObserver(apply)
    watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-expanded'] })
    return () => watch.disconnect()
  }, [canSave])
  const [bands, setBands] = useState(() => bandsFor(window.innerWidth, window.innerHeight))

  const hold = (next: Drag | null) => {
    dragRef.current = next
    setDrag(next)
  }

  const shown = drag?.layout ?? layoutOf(columns)
  const cards = useMemo(() => new Map(columns.flatMap((lane) => lane.tasks.flatMap((t): [string, TaskCardProps][] => (t.id === undefined ? [] : [[t.id, t]])))), [columns])

  const collisionDetection: CollisionDetection = useCallback((detected) => {
    droppables.current = detected.droppableContainers
    let args = detected
    const { pointerCoordinates: pointer, active } = detected
    const initial = active.rect.current.initial
    if (pointer && origin.current && initial) {
      // The page scrolls under a held pointer, and dnd-kit compares the pointer (in the window) with slot rectangles
      // measured at pick-up (before the scroll). Everything is read from the page as it is now instead (R-TASK-5 a).
      const droppableRects = new Map<string | number, ClientRect>()
      for (const c of detected.droppableContainers) if (c.node.current) droppableRects.set(c.id, clientRect(c.node.current))
      const dx = pointer.x - origin.current.x
      const dy = pointer.y - origin.current.y
      const collisionRect = { ...initial, top: initial.top + dy, bottom: initial.bottom + dy, left: initial.left + dx, right: initial.right + dx }
      args = { ...detected, droppableRects, collisionRect }
    }
    const hits = pointerWithin(args)
    let overId = getFirstCollision(hits.length ? hits : rectIntersection(args), 'id')
    if (overId == null) return hopped.current && lastOver.current ? [{ id: lastOver.current }] : []
    if (isLaneDropId(overId)) {
      // Over a lane's own space: aim at its closest card, or at the lane when it has none (the card goes to its end).
      const ids = new Set(dragRef.current?.layout[laneOfDropId(overId)])
      const closest = closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => ids.has(String(c.id))) })[0]?.id
      if (closest !== undefined) overId = closest
    }
    lastOver.current = String(overId)
    return [{ id: overId }]
  }, [])

  // Left and Right jump to the neighbouring lane at the same height; Up and Down step to the next card of the same lane,
  // whatever its height: dnd-kit's own getter picks the closest corner among every card below, which can be another lane's (BUG-128).
  const keyboardCoordinates: KeyboardCoordinateGetter = useCallback((event, args) => {
    const { active, collisionRect, droppableRects, droppableContainers } = args.context
    const rows = event.code === 'ArrowDown' ? 1 : event.code === 'ArrowUp' ? -1 : 0
    if (rows) {
      event.preventDefault()
      const held = dragRef.current
      const target = active && held ? neighbourInLane(held.layout, String(active.id), rows) : undefined
      const node = target === undefined ? undefined : droppableContainers.get(target)?.node.current
      if (!collisionRect || !node) return undefined
      const rect = clientRect(node)
      return { x: collisionRect.left, y: centredTop(rect, collisionRect.height) }
    }
    const step = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0
    if (!step) return undefined
    event.preventDefault()
    const lanes = props.current.columns.map((lane) => lane.status)
    const current = active && dragRef.current ? laneOf(dragRef.current.layout, String(active.id)) : undefined
    const next = current && lanes[lanes.indexOf(current) + step]
    const box = next && droppableRects.get(laneDropId(next))
    if (!collisionRect || !box) return undefined
    const top = Math.min(Math.max(collisionRect.top, box.top + 44), box.top + box.height - collisionRect.height)
    return { x: box.left + (box.width - collisionRect.width) / 2, y: top }
  }, [])

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  )

  const reset = () => {
    pointerY.current = null
    pointerX.current = null
    origin.current = null
    overNow.current = null
    lastOver.current = null
    hopped.current = false
  }

  const onDragStart = ({ active, activatorEvent }: DragStartEvent) => {
    reset()
    setBands(bandsFor(board.current?.clientWidth ?? window.innerWidth, window.innerHeight))
    if (!(activatorEvent instanceof KeyboardEvent)) {
      const point = activatorEvent instanceof TouchEvent ? activatorEvent.touches[0] : (activatorEvent as MouseEvent)
      pointerY.current = point?.clientY ?? null
      pointerX.current = point?.clientX ?? null
      origin.current = point ? { x: point.clientX, y: point.clientY } : null
    }
    const layout = layoutOf(props.current.columns)
    const id = String(active.id)
    const from = laneOf(layout, id)
    if (from) hold({ id, from, index: layout[from]!.indexOf(id), start: layout, layout })
  }

  /** Puts the held card where the pointer (or the keyboard's box) says, relative to the card it is over. */
  const settle = (over: { id: string | number; rect: { top: number; height: number } }, boxTop: number | undefined) => {
    const d = dragRef.current
    if (!d) return
    const y = pointerY.current ?? boxTop
    const below = y !== undefined && y > over.rect.top + over.rect.height / 2
    const from = laneOf(d.layout, d.id)
    const to = isLaneDropId(over.id) ? laneOfDropId(over.id) : laneOf(d.layout, String(over.id))
    // At most one lane change per frame, so a card can never bounce between two lanes.
    if (from !== to && hopped.current) return
    const layout = moveInLayout(d.layout, d.id, String(over.id), below, pointerY.current !== null)
    if (layout === d.layout) return
    if (from !== to) hopped.current = true
    hold({ ...d, layout })
  }

  const onDragOver = ({ active, over }: DragOverEvent) => {
    const d = dragRef.current
    if (!d) return
    // With the pointer, the card's rectangle is read from the page now; dnd-kit's was measured at pick-up.
    const rect = over && (pointerY.current !== null ? (liveRect(over.id) ?? over.rect) : over.rect)
    overNow.current = over && rect ? { id: over.id, rect: { top: rect.top, height: rect.height } } : null
    // Over nothing: the card goes back to its slot, so dropping there cancels.
    if (!over) {
      if (!hopped.current) hold({ ...d, layout: d.start })
      return
    }
    settle(overNow.current ?? over, active.rect.current.translated?.top)
  }

  /** Puts the held card by the pointer against the card under it as the page lays it out now, else the card dnd-kit last reported. */
  const reevaluate = () => {
    const y = pointerY.current
    const x = pointerX.current
    const held = dragRef.current?.id
    if (y === null || x === null) return
    // The pointer is over the held card's own slot: the card is where the pointer is, and the card dnd-kit last reported may predate it (BUG-065).
    const own = held === undefined ? undefined : droppables.current.find((c) => String(c.id) === held)?.node.current
    if (own) {
      const r = clientRect(own)
      if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) return
    }
    const under = droppables.current.find((c) => {
      if (isLaneDropId(c.id) || String(c.id) === held || !c.node.current) return false
      const r = clientRect(c.node.current)
      return x >= r.left && x < r.right && y >= r.top && y < r.bottom
    })
    const id = under?.id ?? overNow.current?.id
    const rect = id !== undefined && liveRect(id)
    if (id === undefined || !rect || isLaneDropId(id)) return
    overNow.current = { id, rect: { top: rect.top, height: rect.height } }
    settle(overNow.current, undefined)
  }

  useEffect(() => {
    // Let the layout settle for a frame after a card changed lane before it may change lane again.
    const frame = requestAnimationFrame(() => {
      hopped.current = false
      // The cards have moved: judge the pointer against the layout as it is now, so no slot is kept from a rectangle read before it (BUG-062).
      reevaluate()
    })
    return () => cancelAnimationFrame(frame)
  }, [drag?.layout])

  // The arrangement the page shows as of its last commit: the cards' rectangles belong to it, not to a layout still waiting to be drawn.
  const resting = useRef<Layout>({})
  useLayoutEffect(() => {
    resting.current = Object.fromEntries(columns.map((lane) => [lane.status, (shown[lane.status] ?? []).filter((id) => cards.has(id))]))
  })

  /**
   * At release, the slot is judged again from the pointer against the board as it rests (BUG-065). The layout held so far was
   * judged from rectangles that can predate the last change under a busy machine; the page itself cannot disagree with itself.
   */
  const judgeAtRest = () => {
    const d = dragRef.current
    if (!d || pointerY.current === null) return
    dragRef.current = { ...d, layout: resting.current }
    hopped.current = false
    reevaluate()
  }

  const holding = drag !== null
  useEffect(() => {
    if (!holding) return
    const follow = (event: MouseEvent | TouchEvent) => {
      if (pointerY.current === null) return
      const point = 'touches' in event ? event.touches[0] : event
      pointerY.current = point?.clientY ?? pointerY.current
      pointerX.current = point?.clientX ?? pointerX.current
      reevaluate()
    }
    document.addEventListener('mousemove', follow)
    document.addEventListener('touchmove', follow)
    return () => {
      document.removeEventListener('mousemove', follow)
      document.removeEventListener('touchmove', follow)
    }
  }, [holding])

  const onDragEnd = ({ over }: DragEndEvent) => {
    judgeAtRest()
    const d = dragRef.current
    reset()
    if (!d) return
    const at = positionOf(d.layout, d.id)
    const lane = at && d.layout[at.status]
    const task = cache.task(d.id)
    hold(null)
    if (!over || !at || !lane) {
      spoken.current.end = `Cancelled. ${title(d.id)} is back in ${STATUS_LABEL[d.from]}.`
      return
    }
    spoken.current.end = `Dropped ${title(d.id)} in ${STATUS_LABEL[at.status]}, position ${at.position} of ${at.total}.`
    if (!task || (at.status === d.from && at.position - 1 === d.index)) return
    // The lane as it is now, older Done tasks included, and the task's own place as it is now (R-TASK-5b, e).
    const here = cache.lane(props.current.scope, at.status, true).map((t) => t.id)
    const card = cards.get(d.id)
    const { onMoved: moved } = props.current
    void send({
      type: 'task.place',
      payload: { id: d.id, status: at.status, ...neighbours(here, lane, d.id) },
      expect: { status: task.status, order: task.order },
    }).then((reply) => {
      if (reply.kind === 'ok' && task.status !== at.status && card) moved?.(card, at.status)
    })
  }

  const onDragCancel = () => {
    const d = dragRef.current
    reset()
    hold(null)
    if (d) spoken.current.end = `Cancelled. ${title(d.id)} is back in ${STATUS_LABEL[d.from]}.`
  }

  /** The Move menu's pick: the card takes `index` among its target lane's other cards (Q-049). Same command and same rules as a drop. */
  const move = (card: TaskCardProps, status: Status, index: number) => {
    const task = card.id ? cache.task(card.id) : undefined
    if (!card.id || !task) return
    const id = card.id
    const others = (layoutOf(columns)[status] ?? []).filter((t) => t !== id)
    const slot = [...others.slice(0, index), id, ...others.slice(index)]
    setRefocus(id)
    setAnnouncement(`Moved ${card.title} to position ${index + 1} of ${slot.length} in ${STATUS_LABEL[status]}.`)
    void send({
      type: 'task.place',
      payload: { id, status, ...neighbours(cache.lane(scope, status, true).map((t) => t.id), slot, id) },
      expect: { status: task.status, order: task.order },
    }).then((reply) => {
      if (reply.kind === 'ok' && task.status !== status) onMoved?.(card, status)
      setRefocus(null)
    })
  }

  const title = (id: string | number) => cards.get(String(id))?.title ?? 'task'
  const where = (id: string | number) => (dragRef.current ? positionOf(dragRef.current.layout, String(id)) : undefined)
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const at = where(active.id)
      // The first onDragOver repeats the pick-up position; it must not replace "Picked up".
      spoken.current.over = at ? `Moved to ${STATUS_LABEL[at.status]}, position ${at.position} of ${at.total}.` : ''
      return `Picked up ${title(active.id)}.${at ? ` Position ${at.position} of ${at.total} in ${STATUS_LABEL[at.status]}.` : ''}`
    },
    onDragOver: ({ active }) => {
      const at = where(active.id)
      const text = at ? `Moved to ${STATUS_LABEL[at.status]}, position ${at.position} of ${at.total}.` : ''
      if (!text || text === spoken.current.over) return undefined
      spoken.current.over = text
      return text
    },
    onDragEnd: () => spoken.current.end,
    onDragCancel: () => spoken.current.end,
  }

  /** Board's Move menu for a card of `lane` (`ids` is what the lane shows); every item is off while nothing can be saved. */
  const moveMenuOf = (lane: BoardLane, ids: string[], id: string): MenuItem[] => {
    const shownLane = { ...lane, tasks: ids.map((t) => cards.get(t)!) }
    const items = moveItems(move, columns, shownLane, cards.get(id)!, ids.indexOf(id))
    return canSave ? items : items.map((item) => ('label' in item ? { ...item, disabled: true } : item))
  }

  const target = drag ? laneOf(drag.layout, drag.id) : undefined
  const lifted = drag && target ? cards.get(drag.id) : undefined

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      autoScroll={{ canScroll, threshold: bands }}
      accessibility={{ announcements, screenReaderInstructions: { draggable: DRAG_INSTRUCTIONS } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <div ref={board} className={cx('cc-board', className)}>
        {columns.map((lane) => {
          const pending = lane.status === 'pending'
          const ids = (shown[lane.status] ?? []).filter((id) => cards.has(id))
          return (
            <DropLane key={lane.status} status={lane.status} disabled={readOnly}>
              <BoardColumn
                status={lane.status}
                count={ids.length}
                readOnly={readOnly}
                loading={loading}
                addable={!readOnly && pending}
                onAdd={pending ? onAdd : undefined}
                addLabel={addLabel}
                empty={pending ? empty : null}
                olderCount={lane.olderCount}
                olderOpen={lane.olderOpen}
                onShowOlder={lane.onShowOlder}
                dropTarget={lane.dropTarget ?? lane.status === target}
              >
                <SortableContext items={ids} strategy={noShift}>
                  {ids.map((id) => (
                    <SortableCard
                      key={id}
                      task={cards.get(id)!}
                      status={lane.status}
                      readOnly={readOnly}
                      canSave={canSave}
                      moveMenu={readOnly ? undefined : moveMenuOf(lane, ids, id)}
                      refocus={refocus === id}
                      onOpenTask={onOpenTask}
                      onTaskAction={onTaskAction}
                    />
                  ))}
                </SortableContext>
              </BoardColumn>
            </DropLane>
          )
        })}
      </div>
      <div role="status" className="cc-sr">{announcement}</div>
      {canSave ? null : <span id={REASON_ID} className="cc-sr">{CANNOT_SAVE_REASON}</span>}
      <DragOverlay dropAnimation={null}>
        {lifted && target ? (
          <div aria-hidden="true" inert>
            <TaskCard {...lifted} status={target} dragging />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
