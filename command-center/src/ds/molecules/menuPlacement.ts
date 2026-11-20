export interface Box {
  top: number
  left: number
  right: number
  bottom: number
}

export interface PlaceInput {
  /** The trigger's bounding rect. */
  trigger: Box
  /** The list's natural size (its height before any cap). */
  list: { width: number; height: number }
  viewport: { width: number; height: number }
  align?: 'start' | 'end'
  /** `up` opens above when the list fits there (or there is more room above), else falls back to below. */
  prefer?: 'down' | 'up'
  /** Space kept between the list and the window edge. */
  margin?: number
  /** Space between the trigger and the list. */
  gap?: number
}

export interface Placement {
  top: number
  left: number
  /** Set when the list is taller than the room on the side it opens to. */
  maxHeight?: number
  /** Opens above the trigger. */
  up: boolean
  /** Aligned to the trigger's start edge (otherwise its end edge). */
  start: boolean
}

/**
 * Where a menu list goes, in window coordinates: below and start-aligned by default, above when there is
 * more room there (or, with `prefer: 'up'`, when it fits there), to the other edge when it would pass the window's side, always inside the margin.
 */
export function placeMenu({ trigger, list, viewport, align = 'start', prefer = 'down', margin = 8, gap = 4 }: PlaceInput): Placement {
  const below = viewport.height - trigger.bottom - gap - margin
  const above = trigger.top - gap - margin
  const up = prefer === 'up' ? list.height <= above || above > below : list.height > below && above > below
  const room = Math.max(up ? above : below, 0)
  const capped = list.height > room
  const height = capped ? room : list.height
  const top = up ? trigger.top - gap - height : trigger.bottom + gap

  const startLeft = trigger.left
  const endLeft = trigger.right - list.width
  const max = viewport.width - margin - list.width
  const fits = (x: number) => x >= margin && x <= max
  const start = align === 'end' ? !fits(endLeft) && fits(startLeft) : fits(startLeft) || !fits(endLeft)
  const left = Math.max(margin, Math.min(start ? startLeft : endLeft, max))

  return { top, left, maxHeight: capped ? room : undefined, up, start }
}
