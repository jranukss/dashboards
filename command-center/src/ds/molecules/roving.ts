import type { KeyboardEvent } from 'react'

const steps: Record<string, 1 | -1> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/**
 * The radio-group keys (WAI-ARIA): an arrow moves to the next or previous option, wrapping, and selects it.
 * Returns true when it handled the key. Focus follows to the sibling `role="radio"` at the new index.
 * `skip` marks options the arrows pass over (a disabled one); with none left to move to, the key is handled and nothing moves.
 */
export function moveRadio(e: KeyboardEvent, index: number, count: number, select: (next: number) => void, skip?: (index: number) => boolean) {
  const step = steps[e.key]
  if (!step || count === 0) return false
  e.preventDefault()
  let next = (index + step + count) % count
  for (let tried = 1; skip?.(next) && tried < count; tried++) next = (next + step + count) % count
  if (next === index || skip?.(next)) return true
  select(next)
  const radios = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')
  radios?.[next]?.focus()
  return true
}
