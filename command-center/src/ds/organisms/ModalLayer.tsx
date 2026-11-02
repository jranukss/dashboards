import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'

const focusable = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
const fields = '.cc-dialog__body :is(input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled), [contenteditable="true"])'

/** Where focus lands when the layer opens, unless something inside already took it (an `autoFocus` child). */
export type InitialFocus = 'title' | 'field' | 'cancel'

export interface ModalLayerProps {
  /** The full-screen scrim; its only child is the panel. */
  scrimClassName: string
  initialFocus: InitialFocus
  /** A scrim click closes only while nothing has been typed (a Dialog). A Drawer keeps drafts itself, so it always closes. */
  keepTyped: boolean
  onClose?: () => void
  children: ReactNode
}

/** Not hidden, inert or `display: none` (itself or an ancestor inside the panel), so a hidden last control cannot break the wrap. */
function rendered(el: HTMLElement, panel: HTMLElement) {
  for (let node: HTMLElement | null = el; node; node = node === panel ? null : node.parentElement) {
    if (node.hidden || node.hasAttribute('inert')) return false
    const style = getComputedStyle(node)
    if (style.display === 'none' || (node === el && style.visibility === 'hidden')) return false
  }
  return true
}

function pickInitial(panel: HTMLElement, mode: InitialFocus): HTMLElement | null {
  if (mode === 'title') return panel.querySelector<HTMLElement>('h2[tabindex="-1"]')
  const foot = Array.from(panel.querySelectorAll<HTMLElement>('.cc-dialog__foot :is(button:not(:disabled), a[href])'))
  if (mode === 'cancel') return foot.find((b) => b.textContent?.trim() === 'Cancel') ?? foot[0] ?? null
  return panel.querySelector<HTMLElement>(fields) ?? foot.at(-1) ?? null
}

/**
 * The behaviour shared by Dialog and Drawer when they float over the page: focus moves in on open
 * (see `InitialFocus`) and goes back to the opener on close, Tab cycles inside, Escape closes (a Menu or
 * Combobox inside takes its own Escape first), and a scrim click closes. Pressing on the scrim does not
 * move focus out of the panel.
 */
export function ModalLayer({ scrimClassName, initialFocus, keepTyped, onClose, children }: ModalLayerProps) {
  const scrim = useRef<HTMLDivElement>(null)
  const typed = useRef(false)
  const pressedScrim = useRef(false)
  const [opener] = useState(() => document.activeElement)

  useLayoutEffect(() => {
    const panel = scrim.current?.firstElementChild
    if (!(panel instanceof HTMLElement)) return
    if (!panel.contains(document.activeElement)) (pickInitial(panel, initialFocus) ?? panel).focus()
    return () => {
      // If the opener left the page while the layer was open, the page's main takes focus instead of the body.
      const back = opener instanceof HTMLElement && opener !== document.body && opener.isConnected ? opener : document.getElementById('cc-main')
      back?.focus()
    }
  }, [initialFocus, opener])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault()
      e.stopPropagation()
      onClose?.()
      return
    }
    const panel = scrim.current?.firstElementChild
    if (e.key !== 'Tab' || !(panel instanceof HTMLElement)) return
    // Sorted into document order: a selector list is not guaranteed to come back in it.
    // `tabIndex < 0` leaves out the buttons of a radio group that are not its one Tab stop, so the wrap happens at the real last stop.
    const items = Array.from(panel.querySelectorAll<HTMLElement>(focusable)).filter((el) => el.tabIndex >= 0 && rendered(el, panel))
      .sort((x, y) => (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    const active = document.activeElement
    if (items.length === 0) {
      e.preventDefault()
      panel.focus()
    } else if (e.shiftKey && (active === items[0] || active === panel)) {
      e.preventDefault()
      items[items.length - 1].focus()
    } else if (!e.shiftKey && active === items[items.length - 1]) {
      e.preventDefault()
      items[0].focus()
    }
  }

  const onMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    pressedScrim.current = e.target === e.currentTarget
    if (pressedScrim.current) e.preventDefault()
  }

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !pressedScrim.current) return
    pressedScrim.current = false
    if (!(keepTyped && typed.current)) onClose?.()
  }

  return (
    <div
      ref={scrim}
      className={scrimClassName}
      onKeyDown={onKeyDown}
      onMouseDown={onMouseDown}
      onClick={onClick}
      onInput={() => {
        typed.current = true
      }}
    >
      {children}
    </div>
  )
}
