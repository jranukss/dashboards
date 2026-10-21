import type { KeyboardEvent } from 'react'

const steps: Record<string, 1 | -1> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/**
 * The radio-group keys (WAI-ARIA): an arrow moves to the next or previous option, wrapping, and selects it.
 * Returns true when it handled the key. Focus follows to the sibling `role="radio"` at the new index.
 */
export function moveRadio(e: KeyboardEvent, index: number, count: number, select: (next: number) => void) {
  const step = steps[e.key]
  if (!step || count === 0) return false
  e.preventDefault()
  const next = (index + step + count) % count
  select(next)
  const radios = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')
  radios?.[next]?.focus()
  return true
}
