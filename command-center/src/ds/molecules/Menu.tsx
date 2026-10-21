import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { IconName } from '../icons'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'

export type MenuItem =
  | { label: string; icon?: IconName; hint?: string; onSelect?: () => void; danger?: boolean; disabled?: boolean }
  | { separator: true }
  | { heading: string }

export interface MenuProps {
  /** The trigger's accessible name (and its text when there are no children). */
  label: string
  /** With no children: an icon-only trigger. */
  icon?: IconName
  children?: ReactNode
  items: MenuItem[]
  align?: 'start' | 'end'
  variant?: 'secondary' | 'ghost'
  size?: 'sm' | 'md'
  defaultOpen?: boolean
  triggerTitle?: string
  triggerRole?: string
  triggerClassName?: string
  /** Runs first; call `preventDefault` to keep the menu from reacting to the key (the card grip does for Space). */
  onTriggerKeyDown?: React.KeyboardEventHandler
  id?: string
  className?: string
}

/**
 * A button that opens a short list of actions (WAI-ARIA menu button). Opening puts focus on the first
 * item; arrows, Home and End move, Escape closes and returns focus to the button, Tab closes, and so
 * does choosing an item or moving focus outside. The items are not Tab stops.
 */
export function Menu({ label, icon, children, items, align, variant, size, defaultOpen, triggerTitle, triggerRole, triggerClassName, onTriggerKeyDown, id, className }: MenuProps) {
  const generated = useId()
  const base = id ?? generated
  const [open, setOpen] = useState(!!defaultOpen)
  const root = useRef<HTMLDivElement>(null)
  // Which item takes focus after the menu renders: first or last; null once it has.
  const focusOn = useRef<'first' | 'last' | null>(null)

  const enabled = () => Array.from(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])
  const trigger = () => root.current?.querySelector<HTMLElement>(':scope > [aria-haspopup="menu"]')

  useEffect(() => {
    if (!open || !focusOn.current) return
    const all = enabled()
    ;(focusOn.current === 'first' ? all[0] : all[all.length - 1])?.focus()
    focusOn.current = null
  }, [open])

  const openMenu = (at: 'first' | 'last') => {
    setOpen(true)
    focusOn.current = at
  }
  const close = (restoreFocus: boolean) => {
    setOpen(false)
    if (restoreFocus) trigger()?.focus()
  }

  const onTriggerKey = (e: KeyboardEvent<HTMLElement>) => {
    onTriggerKeyDown?.(e)
    if (e.defaultPrevented) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      openMenu(e.key === 'ArrowDown' ? 'first' : 'last')
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      close(true)
    }
  }
  const onListKey = (e: KeyboardEvent<HTMLElement>) => {
    const all = enabled()
    const i = all.indexOf(document.activeElement as HTMLElement)
    const go = (n: number) => {
      e.preventDefault()
      all[(n + all.length) % all.length]?.focus()
    }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(all.length - 1)
    else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close(true)
    } else if (e.key === 'Tab') close(true)
  }
  const toggle = () => (open ? close(false) : openMenu('first'))

  const shared = {
    id: `${base}-btn`,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': open ? ('true' as const) : ('false' as const),
    'aria-controls': base,
    onKeyDown: onTriggerKey,
    onClick: toggle,
  }
  return (
    <div
      ref={root}
      className={cx('cc-menu', className)}
      onBlur={(e) => {
        if (open && !e.currentTarget.contains(e.relatedTarget)) close(false)
      }}
    >
      {icon && !children ? (
        <button
          {...shared}
          type="button"
          className={cx('cc-btn', 'cc-focus', 'cc-btn--icon', `cc-btn--${variant ?? 'secondary'}`, size === 'sm' && 'cc-btn--sm', triggerClassName)}
          aria-label={label}
          title={triggerTitle ?? label}
          aria-roledescription={triggerRole}
        >
          <Icon name={icon} size={size === 'sm' ? 14 : 16} />
        </button>
      ) : (
        <Button {...shared} variant={variant} size={size} icon={icon} iconAfter="chevronDown" className={triggerClassName}>
          {children ?? label}
        </Button>
      )}
      {open ? (
        <div id={base} role="menu" aria-labelledby={`${base}-btn`} className={cx('cc-menu__list', align === 'end' && 'cc-menu__list--end')} onKeyDown={onListKey}>
          {items.map((it, i) => {
            if ('separator' in it) return <div key={i} role="separator" className="cc-menu__sep" />
            if ('heading' in it) return <div key={i} role="presentation" className="cc-menu__heading overline">{it.heading}</div>
            return (
              <button
                key={i}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={it.disabled}
                className={cx('cc-menu__item', it.danger && 'cc-menu__item--danger')}
                onClick={() => {
                  close(true)
                  it.onSelect?.()
                }}
              >
                {it.icon ? <Icon name={it.icon} size={16} /> : <span className="cc-menu__noicon" aria-hidden="true" />}
                <span className="cc-menu__label">{it.label}</span>
                {it.hint ? <span className="cc-menu__hint caption">{it.hint}</span> : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
