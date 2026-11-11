import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/**
 * A new page whose focused element left with the old one (Back or Forward, the command bar, a toast's View, a card link)
 * would leave focus on the body, so the next Tab starts from the top and a screen reader loses its place. Focus goes to
 * `main` instead. Focus that is still somewhere on the page stays (a tab link, the opener of a dialog), the first load
 * is left alone so Skip to content stays the first Tab stop, and a drawer opening or closing only changes the query.
 */
export function useRouteFocus() {
  const { pathname } = useLocation()
  const shown = useRef(pathname)
  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    const active = document.activeElement
    if (!active || active === document.body) document.getElementById('cc-main')?.focus()
  }, [pathname])
}
