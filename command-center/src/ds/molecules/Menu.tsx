import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { IconName } from '../icons'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'
import { placeMenu } from './menuPlacement'

export type MenuItem =
  | {
      label: string
      icon?: IconName
      hint?: string
      /** Second line under the label. */
      desc?: string
      /** Defined: a radio menu item (`menuitemradio`) with a check on the chosen one. */
      checked?: boolean
      onSelect?: () => void
      danger?: boolean
      disabled?: boolean
    }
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
  /** With an icon: show the label beside it instead of an icon-only button. */
  showLabel?: boolean
  /** Open above the button when the list fits there. */
  placement?: 'down' | 'up'
  disabled?: boolean
  /** Accessible name when the visible text alone is not enough; starts with the visible text (WCAG 2.5.3). */
  triggerLabel?: string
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
 * A button that opens a short list of actions (WAI-ARIA menu button). Opening puts focus on the checked
 * item, else the first; arrows, Home and End move, Escape closes and returns focus to the button, Tab closes, and so
 * does choosing an item or moving focus outside. The items are not Tab stops. The list is drawn in a
 * portal on the enclosing modal layer, the page's `<main>` or the body and placed from the button's rect, so no ancestor clips it (see `placeMenu`).
 */
export function Menu({ label, icon, children, items, align, showLabel, placement, disabled, triggerLabel, variant, size, defaultOpen, triggerTitle, triggerRole, triggerClassName, onTriggerKeyDown, id, className }: MenuProps) {
  const generated = useId()
  const base = id ?? generated
  const [open, setOpen] = useState(!!defaultOpen)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // Where the open list is drawn: the open Dialog or Drawer when the Menu is in one (an aria-modal subtree hides everything outside it), else the page's <main> (so it stays inside a landmark), else the body.
  const [host, setHost] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setHost(root.current?.closest<HTMLElement>('[aria-modal="true"], main, [role="main"]') ?? document.body)
  }, [])
  // Which item takes focus after the menu renders: the checked or first one, or the last; null once it has.
  const focusOn = useRef<'first' | 'last' | null>(null)

  const enabled = () => Array.from(list.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)') ?? [])
  const trigger = () => root.current?.querySelector<HTMLElement>(':scope > [aria-haspopup="menu"]')

  useLayoutEffect(() => {
    const el = list.current
    const button = trigger()
    if (!open || !host || !el || !button) return
    const place = () => {
      el.style.maxHeight = ''
      const p = placeMenu({
        trigger: button.getBoundingClientRect(),
        list: {
          width: el.offsetWidth,
          height: el.scrollHeight + el.offsetHeight - el.clientHeight,
        },
        viewport: {
          width: document.documentElement.clientWidth,
          height: window.innerHeight,
        },
        align,
        prefer: placement,
      })
      el.style.top = `${p.top}px`
      el.style.left = `${p.left}px`
      el.style.maxHeight = p.maxHeight === undefined ? '' : `${p.maxHeight}px`
      el.classList.toggle('cc-menu__list--up', p.up)
      el.classList.toggle('cc-menu__list--start', p.start)
    }
    const onScroll = (e: Event) => {
      if (!(e.target instanceof Node && el.contains(e.target))) place()
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, host, align, placement])

  useEffect(() => {
    if (!open || !focusOn.current) return
    const all = enabled()
    const checked = all.find((el) => el.getAttribute('aria-checked') === 'true')
    ;(focusOn.current === 'first' ? (checked ?? all[0]) : all[all.length - 1])?.focus()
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
  const iconOnly = icon && !children && !showLabel
  return (
    <div
      ref={root}
      className={cx('cc-menu', className)}
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null
        if (open && !e.currentTarget.contains(to) && !list.current?.contains(to)) close(false)
      }}
    >
      {iconOnly ? (
        <button
          {...shared}
          type="button"
          disabled={disabled}
          className={cx('cc-btn', 'cc-focus', 'cc-btn--icon', `cc-btn--${variant ?? 'secondary'}`, size === 'sm' && 'cc-btn--sm', triggerClassName)}
          aria-label={triggerLabel ?? label}
          title={triggerTitle ?? label}
          aria-roledescription={triggerRole}
        >
          <Icon name={icon} size={size === 'sm' ? 14 : 16} />
        </button>
      ) : (
        <Button {...shared} variant={variant} size={size} icon={icon} iconAfter="chevronDown" className={triggerClassName} disabled={disabled} aria-label={triggerLabel}>
          {children ?? label}
        </Button>
      )}
      {open && host
        ? createPortal(
            <div className="cc-menu__portal">
              <div
                ref={list}
                id={base}
                role="menu"
                aria-labelledby={`${base}-btn`}
                className={cx('cc-menu__list', 'cc-menu__list--fixed', align === 'end' && 'cc-menu__list--end')}
                onKeyDown={onListKey}
              >
                {items.map((it, i) => {
                  if ('separator' in it) return <div key={i} role="separator" className="cc-menu__sep" />
                  if ('heading' in it)
                    return (
                      <div key={i} role="presentation" className="cc-menu__heading overline">
                        {it.heading}
                      </div>
                    )
                  const radio = it.checked !== undefined
                  return (
                    <button
                      key={i}
                      type="button"
                      role={radio ? 'menuitemradio' : 'menuitem'}
                      aria-checked={radio ? it.checked : undefined}
                      tabIndex={-1}
                      disabled={it.disabled}
                      className={cx('cc-menu__item', it.danger && 'cc-menu__item--danger')}
                      onClick={() => {
                        close(true)
                        it.onSelect?.()
                      }}
                    >
                      {radio ? (
                        <span className="cc-menu__check" aria-hidden="true">
                          {it.checked ? <Icon name="check" size={14} strokeWidth={2.5} /> : null}
                        </span>
                      ) : it.icon ? (
                        <Icon name={it.icon} size={16} />
                      ) : (
                        <span className="cc-menu__noicon" aria-hidden="true" />
                      )}
                      {it.desc ? (
                        <span className="cc-menu__col">
                          <span className="cc-menu__label">{it.label}</span>
                          <span className="cc-menu__desc caption">{it.desc}</span>
                        </span>
                      ) : (
                        <span className="cc-menu__label">{it.label}</span>
                      )}
                      {it.hint ? <span className="cc-menu__hint caption">{it.hint}</span> : null}
                    </button>
                  )
                })}
              </div>
            </div>,
            host,
          )
        : null}
    </div>
  )
}
