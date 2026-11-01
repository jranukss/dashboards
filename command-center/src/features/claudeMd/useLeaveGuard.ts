import { useEffect } from 'react'

/**
 * While `active`, a click on a link that leaves the current page is stopped and handed to `onLeave` with the address,
 * so the page can ask first; a reload or closing the tab gets the browser's own question. Links within the page
 * (`#claude-md`), links that open elsewhere and clicks with a modifier key are not guarded. The router's Back button
 * cannot be stopped from here.
 */
export function useLeaveGuard(active: boolean, onLeave: (to: string) => void) {
  useEffect(() => {
    if (!active) return
    // In the capture phase on the document, so it runs before the shell's own link handling.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = (e.target as Element).closest('a[href]') as HTMLAnchorElement | null
      if (!link || link.getAttribute('target')) return
      const url = new URL(link.href)
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return
      e.preventDefault()
      e.stopPropagation()
      onLeave(`${url.pathname}${url.search}${url.hash}`)
    }
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    document.addEventListener('click', onClick, true)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [active, onLeave])
}
