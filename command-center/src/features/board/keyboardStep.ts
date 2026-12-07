import { laneOf } from './placement.ts'
import type { Layout } from './placement.ts'

/** The card `rows` places below (or above, when negative) `id` in its own lane, or undefined at the lane's edge (BUG-128). */
export function neighbourInLane(layout: Layout, id: string, rows: number): string | undefined {
  const lane = laneOf(layout, id)
  const cards = lane && layout[lane]
  return cards?.[cards.indexOf(id) + rows]
}

/** The top that centres a box of `height` on `target`: its centre is then closest to that card's slot, whatever either height. */
export const centredTop = (target: { top: number; height: number }, height: number): number => target.top + (target.height - height) / 2
