import { useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { cx } from '../model'
import { IconButton } from '../atoms/IconButton'

export interface AppShellProps {
  sidebar?: ReactNode
  children?: ReactNode
  /** Page-level banners, above the content. */
  banner?: ReactNode
  /** Pins light or dark for this subtree; otherwise the app follows Windows. */
  theme?: 'light' | 'dark'
  /** The top bar's name on narrow screens. */
  title?: string
  /** Narrow screens: the sidebar overlay is open. Controlled when given. */
  menuOpen?: boolean
  onMenuToggle?: (open: boolean) => void
  className?: string
}

/**
 * The page frame: sidebar on the left, the page in a padded main column. Below 768px the sidebar
 * goes behind a Menu button in a top bar (the page's banner landmark) and opens as an overlay; Escape and a scrim click close it and return focus to the Menu button. The
 * first Tab stop is "Skip to content", which moves focus to `main#cc-main`.
 */
export function AppShell({ sidebar, children, banner, theme, title, menuOpen, onMenuToggle, className }: AppShellProps) {
  const [own, setOwn] = useState(false)
  const open = menuOpen ?? own
  const top = useRef<HTMLElement>(null)
  const set = (next: boolean) => {
    setOwn(next)
    onMenuToggle?.(next)
  }
  const closeToMenu = () => {
    set(false)
    top.current?.querySelector('button')?.focus()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || !open || e.defaultPrevented) return
    e.preventDefault()
    closeToMenu()
  }
  const skip = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    document.getElementById('cc-main')?.focus()
  }
  return (
    <div className={cx('cc-root', 'cc-shell', open && 'cc-shell--menu', className)} data-theme={theme} onKeyDown={onKeyDown}>
      <a href="#cc-main" className="cc-skip cc-focus" onClick={skip}>Skip to content</a>
      <header ref={top} className="cc-shell__top">
        {sidebar ? <IconButton icon={open ? 'close' : 'menu'} label="Menu" variant="ghost" aria-expanded={open ? 'true' : 'false'} aria-controls="cc-shell-side" onClick={() => set(!open)} /> : null}
        <span className="cc-side__name">{title || 'Command Center'}</span>
      </header>
      {sidebar ? <div id="cc-shell-side" className="cc-shell__side">{sidebar}</div> : null}
      {open && sidebar ? <div className="cc-shell__scrim" aria-hidden="true" onClick={closeToMenu} /> : null}
      <main id="cc-main" tabIndex={-1} className="cc-shell__main">
        {banner ?? null}
        {children}
      </main>
    </div>
  )
}
