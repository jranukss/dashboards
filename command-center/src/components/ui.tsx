import { useEffect, useRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { Owner, Status } from '../state/types'
import { STATUS_LABEL } from '../state/types'
import { cx } from '../lib/util'

/* ---------------------------------------------------------------- icons */

const paths = {
  home: 'M3 10.5 12 3l9 7.5V21H3z',
  notes: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6',
  plus: 'M12 5v14M5 12h14',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  play: 'm6 4 14 8-14 8z',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5',
  close: 'M6 6l12 12M18 6 6 18',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
  folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  check: 'M5 12l5 5L20 7',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  menu: 'M4 6h16M4 12h16M4 18h16',
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  terminal: 'M4 5h16v14H4zM7 9l3 3-3 3M12 15h5',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  chat: 'M4 5h16v11H9l-5 4z',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  book: 'M5 4a1 1 0 0 1 1-1h13v15H6a1 1 0 0 0-1 1zM5 19a2 2 0 0 0 2 2h12v-3M9 7h6',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  send: 'M4 12 20 4l-6 16-3-7z',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
}
export type IconName = keyof typeof paths

export function Icon({ name, size = 16, className, strokeWidth = 2 }: { name: IconName; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={cx('flex-none', className)}>
      <path d={paths[name]} />
    </svg>
  )
}

/* -------------------------------------------------------------- buttons */

type Variant = 'primary' | 'secondary' | 'dark' | 'ghost' | 'danger' | 'onDark'
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-white border border-accent hover:bg-accent-ink',
  secondary: 'bg-surface text-ink border border-line-2 hover:bg-app',
  dark: 'bg-ink text-white border border-ink hover:bg-ink-2',
  ghost: 'bg-transparent text-ink-2 border border-transparent hover:bg-app',
  danger: 'bg-transparent text-danger border border-transparent hover:bg-red-50',
  onDark: 'bg-transparent text-white border border-[#4A4F5A] hover:bg-white/10',
}

export function Button({ variant = 'secondary', size = 'md', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        size === 'md' ? 'min-h-11 px-4 text-sm' : 'min-h-8 px-2.5 text-xs rounded-lg',
        variants[variant],
        className,
      )}
    >
      {children}
    </button>
  )
}

export function IconButton({ label, icon, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: IconName }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className={cx('inline-flex size-11 items-center justify-center rounded-[10px] text-ink-2 hover:bg-app cursor-pointer', className)}>
      <Icon name={icon} size={18} />
    </button>
  )
}

/* ---------------------------------------------------------------- chips */

export const statusChipClass: Record<Status, string> = {
  pending: 'bg-pending-soft text-pending-ink',
  in_progress: 'bg-progress-soft text-progress-ink',
  waiting: 'bg-wait-soft text-wait-ink',
  review: 'bg-review-soft text-review-ink',
  done: 'bg-done-soft text-done-ink',
}

export const statusBarColor: Record<Status, string> = {
  pending: '#B9BECA',
  in_progress: '#2B59D9',
  waiting: '#E07A12',
  review: '#7A4FD6',
  done: '#1C8A57',
}

export function StatusChip({ status, className }: { status: Status; className?: string }) {
  return <span className={cx('inline-flex rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap', statusChipClass[status], className)}>{STATUS_LABEL[status]}</span>
}

export function OwnerTag({ owner }: { owner: Owner }) {
  return owner === 'claude' ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-ink px-1.5 py-px text-xs font-medium text-white">
      <Icon name="spark" size={11} strokeWidth={2.4} />
      Claude
    </span>
  ) : (
    <span className="inline-flex items-center rounded-md border border-line-2 bg-surface px-1.5 py-px text-xs font-medium text-ink-2">You</span>
  )
}

export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <span aria-hidden="true" className="inline-block flex-none rounded-[3px]" style={{ width: size, height: size, background: color }} />
}

export function Pulse({ color = 'accent' }: { color?: 'accent' | 'wait' }) {
  return <span aria-hidden="true" className={cx('inline-block size-2 flex-none rounded-full', color === 'accent' ? 'cc-pulse bg-accent' : 'bg-wait')} />
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line-2 bg-surface px-1.5 py-0.5 font-mono text-xs text-ink-2">{children}</kbd>
}

/* --------------------------------------------------------- form fields */

export const inputClass = 'w-full min-h-11 rounded-[10px] border border-line-2 bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft'
export const textareaClass = 'w-full rounded-[10px] border border-line-2 bg-surface px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft resize-y'

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-semibold">
        {label} {hint && <span className="font-normal text-muted">— {hint}</span>}
      </label>
      {children}
    </div>
  )
}

/** Toggle tiles used for "who handles it", "where it runs", purposes, filters. */
export function Segmented<T extends string>({ value, onChange, options, label, pill }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; hint?: string; count?: number }[]; label: string; pill?: boolean }) {
  if (pill)
    return (
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cx('min-h-10 rounded-full px-3.5 text-sm cursor-pointer border', value === o.value ? 'bg-ink text-white border-ink font-semibold' : 'bg-surface text-ink border-line-2 hover:bg-app')}
          >
            {o.label}
            {o.count !== undefined && <span className="ml-1.5 font-mono text-xs opacity-75">{o.count}</span>}
          </button>
        ))}
      </div>
    )
  return (
    <div role="group" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('flex min-h-15 flex-col items-start gap-0.5 rounded-[10px] px-3 py-2 text-left cursor-pointer', value === o.value ? 'border-2 border-accent bg-[#F3F6FE]' : 'border border-line-2 bg-surface hover:bg-app')}
        >
          <span className="text-sm font-semibold">{o.label}</span>
          {o.hint && <span className="text-xs text-muted">{o.hint}</span>}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------ modal / drawer */

function useEscape(onClose: () => void, layer: 'modal' | 'drawer') {
  useEffect(() => {
    // Esc closes only the top layer: a drawer ignores it while a modal is open over it.
    const h = (e: KeyboardEvent) => e.key === 'Escape' && (layer === 'modal' || !document.querySelector('[data-layer="modal"]')) && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, layer])
}

export function Modal({ title, onClose, children, footer, width = 560, top = false }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number; top?: boolean }) {
  useEscape(onClose, 'modal')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[data-autofocus], input, textarea, select')
    el?.focus()
  }, [])
  return (
    <div data-layer="modal" className={cx('fixed inset-0 z-40 flex justify-center bg-ink/40 p-4', top ? 'items-start pt-[10vh]' : 'items-center')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="cc-in flex max-h-[88vh] w-full flex-col overflow-hidden rounded-2xl bg-surface shadow-[0_20px_50px_rgba(21,23,28,0.35)]" style={{ maxWidth: width }}>
        <div className="flex items-center gap-2 px-6 pt-5 pb-2">
          <h2 className="flex-1 text-xl font-bold">{title}</h2>
          <IconButton label="Close" icon="close" onClick={onClose} />
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto px-6 pb-2">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 px-6 pt-3 pb-5">{footer}</div>}
      </div>
    </div>
  )
}

export function Drawer({ label, onClose, children, width = 560 }: { label: string; onClose: () => void; children: ReactNode; width?: number }) {
  useEscape(onClose, 'drawer')
  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-ink/25" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" aria-label={label} className="cc-slide flex h-full w-full flex-col border-l border-line bg-surface shadow-[-20px_0_50px_rgba(21,23,28,0.18)]" style={{ maxWidth: width }}>
        {children}
      </aside>
    </div>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-[14px] border border-line bg-surface', className)}>{children}</div>
}
