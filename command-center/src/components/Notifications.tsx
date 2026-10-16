import { useStore } from '../state/store'
import { Icon, IconButton } from './ui'
import { cx } from '../lib/util'

/** In-app toasts along the bottom. */
export function Toasts() {
  const s = useStore()
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4">
      {s.toasts.map((t) => (
        <div key={t.id} className="cc-in pointer-events-auto flex min-h-12 max-w-[520px] items-center gap-3 rounded-xl bg-ink px-4 py-2 text-sm font-medium text-white shadow-lg">
          <span className={cx(t.tone === 'warn' ? 'text-[#F6B46B]' : t.tone === 'info' ? 'text-[#9DB7FF]' : 'text-[#7FD1A4]')}>
            <Icon name={t.tone === 'warn' ? 'spark' : 'check'} />
          </span>
          <span className="flex-1">{t.text}</span>
          {t.action && (
            <button type="button" onClick={t.action.run} className="min-h-9 rounded-lg px-2 font-semibold text-[#9DB7FF] hover:bg-white/10 cursor-pointer">
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

/** Desktop-style notifications, top right. In the desktop app these become real OS notifications. */
export function SystemNotifications() {
  const s = useStore()
  return (
    <div aria-live="assertive" className="pointer-events-none fixed top-4 right-4 z-50 flex w-[400px] max-w-[calc(100vw-32px)] flex-col gap-2">
      {s.systemNotes.map((n) => (
        <div key={n.id} className="cc-slide pointer-events-auto flex gap-3 rounded-2xl border border-line bg-white/95 p-3.5 shadow-[0_16px_40px_rgba(21,23,28,0.25)] backdrop-blur">
          <span className="flex size-9 flex-none items-center justify-center rounded-[9px] bg-ink text-sm font-bold text-white">CC</span>
          <button
            type="button"
            className="min-w-0 flex-1 text-left cursor-pointer"
            onClick={() => {
              if (n.taskId) s.openTask(n.taskId)
              s.dismissSystem(n.id)
            }}
          >
            <span className="flex justify-between text-xs text-muted">
              <span>Command Center</span>
              <span>now</span>
            </span>
            <span className="mt-0.5 block text-sm font-semibold">{n.title}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{n.body}</span>
          </button>
          <IconButton label="Dismiss" icon="close" className="-mt-1.5 -mr-1.5 size-9" onClick={() => s.dismissSystem(n.id)} />
        </div>
      ))}
    </div>
  )
}
