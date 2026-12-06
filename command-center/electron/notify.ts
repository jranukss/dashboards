/**
 * OS notifications while the app runs with no window (T20.10, ADR-021, C-NOTE-4). On macOS closing the window leaves the app running, so main posts the notification
 * itself from the helper's `notify` pushes, with v1's copy and rules: the Notifications switch, once per request, nothing for an archived project (Q-039). While a
 * window exists the page posts them (src/features/notifications.ts), so the two never post at the same time. On Windows closing the window quits the app: nothing here.
 * Pure: Electron's `Notification` and the window are injected.
 */
import type { HelperPush } from './helper.ts'

type NotifyPush = Extract<HelperPush, { cmd: 'notify' }>

/** Where a click goes: the session's page, and for a waiting prompt the oldest card (router state `{ focus: 'card' }`, the Respond path). */
export interface NotificationTarget {
  sessionId: string
  focus?: 'card'
}

/** The slice of Electron's `Notification` this uses. */
export interface NativeNotification {
  on(event: 'click' | 'close', listener: () => void): unknown
  show(): void
}

export interface NotifierDeps {
  platform: NodeJS.Platform
  /** Makes a notification, not yet shown. */
  create: (options: { title: string; body: string }) => NativeNotification
  /** A window exists (open, minimised or hidden): the page posts the notification then. */
  windowExists: () => boolean
  /** Opens the window on the session. */
  open: (target: NotificationTarget) => void
}

export interface Notifier {
  /** The Notifications switch's stored value, from the helper's `attention` pushes. */
  setEnabled(on: boolean): void
  /** One `notify` push: posts at most one notification for it. */
  notify(push: NotifyPush): void
}

/** C-NOTE-1 and C-NOTE-2: "‹title› · ‹project or General› — ‹question line›". */
const waitingText = ({ title, project, line }: NotifyPush) => ({ title: 'Claude needs an answer', body: `${title} · ${project ?? 'General'}${line ? ` — ${line}` : ''}` })

/** C-NOTE-3: "Claude finished · ‹task title› · ‹project›", all of it the title. */
const finishedText = ({ title, project }: NotifyPush) => ({ title: `Claude finished · ${title} · ${project ?? 'General'}`, body: '' })

export function createNotifier({ platform, create, windowExists, open }: NotifierDeps): Notifier {
  let enabled = false
  // Electron closes a notification that is garbage collected, so a shown one is held until it is clicked or closed.
  const shown = new Set<NativeNotification>()
  return {
    setEnabled: (on) => void (enabled = on),
    notify(push) {
      if (platform !== 'darwin' || !enabled || push.archived || windowExists()) return
      const notification = create(push.kind === 'waiting' ? waitingText(push) : finishedText(push))
      shown.add(notification)
      notification.on('close', () => void shown.delete(notification))
      notification.on('click', () => {
        shown.delete(notification)
        open({ sessionId: push.sessionId, ...(push.kind === 'waiting' && { focus: 'card' as const }) })
      })
      notification.show()
    },
  }
}
