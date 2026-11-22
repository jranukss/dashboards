/** How to find an element again after a page change destroyed it: its id, its label or its link target. */
export function describeFocus(el: Element | null): string | undefined {
  if (!(el instanceof HTMLElement) || el === document.body) return undefined
  const escape = (value: string) => value.replace(/["\\]/g, '\\$&')
  if (el.id) return `#${CSS.escape(el.id)}`
  const label = el.getAttribute('aria-label')
  if (label) return `${el.localName}[aria-label="${escape(label)}"]`
  const href = el.getAttribute('href')
  if (href) return `a[href="${escape(href)}"]`
  return undefined
}

/**
 * Focus goes back to the element that opened a page after Close took Juan back to it (the page's own elements are new then, so the
 * old one is found again by `selector`). It waits a few frames for the page to be there; if it never is, focus stays where the app put it.
 */
export function restoreFocus(selector: string | undefined, tries = 30) {
  if (!selector) return
  const attempt = (left: number) => {
    const target = document.querySelector<HTMLElement>(selector)
    if (target) target.focus()
    else if (left > 0) setTimeout(() => attempt(left - 1), 20)
  }
  setTimeout(() => attempt(tries), 0)
}
