import type { MouseEvent } from 'react'
import { useNavigate } from 'react-router'

/**
 * A click handler for a subtree of plain design-system anchors: a plain left click on a link to this app
 * navigates with the router instead of reloading the page. `after` runs once it has (the shell closes its overlay).
 */
export function useInAppLinks(after?: () => void) {
  const navigate = useNavigate()
  return (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const link = (e.target as Element).closest('a[href]')
    if (!link || link.getAttribute('target')) return
    const url = new URL((link as HTMLAnchorElement).href)
    if (url.origin !== location.origin) return
    e.preventDefault()
    navigate(`${url.pathname}${url.search}${url.hash}`)
    after?.()
  }
}
