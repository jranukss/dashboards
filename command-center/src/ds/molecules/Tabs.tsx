import { useState, type KeyboardEvent } from 'react'
import { cx } from '../model'

export interface TabsProps {
  tabs: Array<{ id: string; label: string; count?: number; countLabel?: string; href?: string }>
  active?: string
  onChange?: (id: string) => void
  /** The `nav` or tablist name; "Sections" by default. */
  label?: string
  className?: string
}

type TabItem = TabsProps['tabs'][number]

/** The count stays visible and is followed by its hidden meaning, so the name starts with the visible text: "Board 5 open tasks" (TR-005). */
function Count({ tab }: { tab: TabItem }) {
  if (tab.count == null) return null
  return (
    <>
      {' '}
      <span className="cc-tab__count mono-sm">{tab.count}</span>{' '}
      <span className="cc-sr">{tab.countLabel ?? 'open tasks'}</span>
    </>
  )
}

/**
 * Sections of one page, the active one underlined. When tabs have `href` (each has a URL, so Back works) it is
 * a `nav` of links with `aria-current="page"`; otherwise an ARIA tablist with a roving tabindex and arrow keys.
 */
export function Tabs({ tabs, active, onChange, label = 'Sections', className }: TabsProps) {
  const [own, setOwn] = useState(tabs[0]?.id)
  const current = active !== undefined ? active : own
  const choose = (id: string) => {
    setOwn(id)
    onChange?.(id)
  }

  if (tabs.some((t) => t.href)) {
    return (
      <nav className={cx('cc-tabs', className)} aria-label={label}>
        {tabs.map((t) => (
          <a key={t.id} href={t.href} className="cc-tab cc-focus" aria-current={t.id === current ? 'page' : undefined} onClick={() => choose(t.id)}>
            {t.label}
            <Count tab={t} />
          </a>
        ))}
      </nav>
    )
  }

  const stop = Math.max(0, tabs.findIndex((t) => t.id === current))
  const onKeyDown = (e: KeyboardEvent<HTMLElement>, index: number) => {
    const jump = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const next = jump ? (index + jump + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    choose(tabs[next].id)
    e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }
  return (
    <div className={cx('cc-tabs', className)} role="tablist" aria-label={label}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          className="cc-tab cc-focus"
          aria-selected={t.id === current ? 'true' : 'false'}
          tabIndex={i === stop ? 0 : -1}
          onClick={() => choose(t.id)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {t.label}
          <Count tab={t} />
        </button>
      ))}
    </div>
  )
}
