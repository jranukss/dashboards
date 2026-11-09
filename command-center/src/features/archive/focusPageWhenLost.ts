/**
 * After a confirmed Archive, Unarchive or Delete the page changes and the button that held focus is gone (BUG-069).
 * Once the new page has rendered, focus goes to the page's main unless something there already has it.
 */
export function focusPageWhenLost() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const active = document.activeElement
      if (!active || active === document.body || !active.isConnected) document.getElementById('cc-main')?.focus()
    }),
  )
}
