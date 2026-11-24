/**
 * Area keys (DQ-012, Juan; areas DQ-016 A, assumed): Ctrl+] and Ctrl+[ (Cmd on macOS) move focus to the next and previous
 * area of the session page, and wrap. The page builds an ordered list of areas for its view; T16.03 adds Requests and T17.02
 * adds Terminal to it. Architecture §5.6.
 */
import { useEffect, useRef } from 'react'

export interface Area {
  id: string
  /** What takes focus; null while the area has nothing to focus (a card that is not there, a box that is disabled). */
  target(): HTMLElement | null
  /** The region that counts as "being in this area" when it is wider than the target (the header around its View switch). */
  within?(): Element | null
}

export type Direction = 1 | -1

function focusable(el: HTMLElement | null): el is HTMLElement {
  return !!el && el.isConnected && !el.closest('[hidden], [inert]') && !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true'
}

/** The platform the keys follow: the preload's `window.cc.platform` in the app, `navigator.platform` in a browser. */
export function currentPlatform(): string {
  const fromApp = (window as { cc?: { platform?: string } }).cc?.platform
  if (fromApp) return fromApp
  const name = navigator.platform
  return /mac/i.test(name) ? 'darwin' : /win/i.test(name) ? 'win32' : 'linux'
}

/** Ctrl+] / Ctrl+[ (Cmd on darwin), matched by the physical key so layouts that need AltGr for a bracket work; no Shift, no Alt. */
export function areaKeyDirection(event: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>, platform: string): Direction | undefined {
  if (event.shiftKey || event.altKey) return undefined
  const mod = platform === 'darwin' ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
  if (!mod) return undefined
  return event.code === 'BracketRight' ? 1 : event.code === 'BracketLeft' ? -1 : undefined
}

/**
 * Focuses the next (1) or previous (-1) area that can take focus, wrapping. The current area is the one holding the focused element;
 * from outside every area, next goes to the first and previous to the last. Answers whether focus moved to an area.
 */
export function moveToArea(areas: readonly Area[], direction: Direction): boolean {
  const active = document.activeElement
  const at = areas.findIndex((area) => {
    const region = area.within?.() ?? area.target()
    return !!region && !!active && region.contains(active)
  })
  const start = at < 0 ? (direction === 1 ? -1 : areas.length) : at
  for (let step = 1; step <= areas.length; step++) {
    const target = areas[(((start + direction * step) % areas.length) + areas.length) % areas.length]?.target() ?? null
    if (focusable(target)) {
      // Chromium gives no :focus-visible to a script's focus after a Ctrl key, so the ring is asked for twice: the option, and a marker
      // that cc.css styles like :focus-visible. The marker goes when the element loses focus, so a click on it later shows no ring.
      target.setAttribute('data-area-focus', '')
      target.addEventListener('blur', () => target.removeAttribute('data-area-focus'), { once: true })
      target.focus({ focusVisible: true } as FocusOptions)
      return true
    }
  }
  return false
}

const MODAL = '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]'

/** Moves focus like the area keys do: nothing happens while a modal dialog is open (its focus trap holds focus). The terminal's key handler calls it too. */
export function focusArea(areas: readonly Area[], direction: Direction): boolean {
  return !document.querySelector(MODAL) && moveToArea(areas, direction)
}

/** Where xterm's own key handler takes the area keys (T17.02): the page's listener leaves them to it, or one key press would move focus twice and land back where it started. */
const OWN_KEYS = '.xterm'

/** Listens for the area keys on the whole page while it is mounted (capture phase, so the message box never types the bracket). Nothing moves under a modal dialog or during IME composition. */
export function useAreaKeys(areas: readonly Area[], platform: string = currentPlatform()) {
  const latest = useRef(areas)
  useEffect(() => {
    latest.current = areas
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = areaKeyDirection(event, platform)
      if (!direction || event.isComposing || document.querySelector(MODAL) || (event.target instanceof Element && event.target.closest(OWN_KEYS))) return
      event.preventDefault()
      moveToArea(latest.current, direction)
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [platform])
}
