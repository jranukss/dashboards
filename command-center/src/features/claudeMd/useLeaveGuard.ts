import { useEffect, useState } from 'react'
import { useBlocker } from 'react-router'

/**
 * While `active`, every navigation that leaves the current page (a link, the Back button, a navigation by code) is
 * held at the router: `blocked` turns true, and `leave` lets it through while `stay` drops it, so the page can ask
 * first. A hash-only change on the same page passes. A reload or closing the tab gets the browser's own question.
 * Needs a data router (`createBrowserRouter`).
 *
 * `focusFallback` returns where focus goes when nothing is focused as the question opens (Back from a page the mouse
 * last clicked), so Keep editing has somewhere to return to. Once the question is gone, a leave keeps focus where it
 * returned only if that is inside `tabStrip` (the strip carries it on to the next page); otherwise it goes to the page's main.
 */
export function useLeaveGuard(active: boolean, options: { tabStrip: string; focusFallback: () => HTMLElement | null }) {
  const { tabStrip, focusFallback } = options
  const [leaving, setLeaving] = useState(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (!active) return false
    if (currentLocation.pathname === nextLocation.pathname && currentLocation.search === nextLocation.search) return false
    const focused = document.activeElement
    if (!focused || focused === document.body) focusFallback()?.focus()
    return true
  })
  const { state, proceed } = blocker
  // The question closes first, so its dialog hands focus back to the opener before the page goes.
  useEffect(() => {
    if (!leaving || state !== 'blocked') return
    if (!document.activeElement?.closest(tabStrip)) document.getElementById('cc-main')?.focus()
    proceed?.()
  }, [leaving, state, proceed, tabStrip])
  // This page can stay mounted across the leave (Context of one project to Context of another), so the next one is asked too.
  useEffect(() => {
    if (leaving && state === 'unblocked') setLeaving(false)
  }, [leaving, state])
  useEffect(() => {
    if (!active) return
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [active])
  return {
    blocked: state === 'blocked' && !leaving,
    stay: () => blocker.reset?.(),
    leave: () => setLeaving(true),
  }
}
