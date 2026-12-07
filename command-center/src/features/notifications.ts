import { cache } from '../data/cache.ts'
import { ccBridge } from './helper/bridge.ts'

/**
 * Notifications for Claude's questions (R-CL-25, ADR-010): the page's Notification API, one per question (task or session,
 * and askedAt) across every open tab. What decides is the Notifications switch in Settings, stored as `settings.notifications`
 * (default Off, BUG-095). In the desktop app main grants the page's permission, so the page's permission decides nothing there;
 * in a browser (the test harness) it also has to be granted. The browser's permission is asked only from the switch
 * (`requestPermission`), never on its own, and read again whenever the window gets focus.
 */

export type PermissionState = 'granted' | 'denied' | 'default' | 'unsupported'

export const permission = (): PermissionState => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)

/** True in the desktop app, whose preload exposes `window.cc`: there is no browser permission step. */
export const inApp = (): boolean => ccBridge() !== undefined

/** The stored switch; an absent value is Off. */
const switchedOn = (): boolean => cache.fields().settings?.notifications === 'on'

/** Asks the browser for the permission. Call it only from a click: the browser then shows its prompt. */
export async function requestPermission(): Promise<PermissionState> {
  if (typeof Notification === 'undefined') return 'unsupported'
  await Notification.requestPermission()
  return permission()
}

/** Calls `listener` with the new permission when it changed, checked each time the window gets focus. Returns the way to stop. */
export function watchPermission(listener: (state: PermissionState) => void): () => void {
  let last = permission()
  const onFocus = () => {
    const now = permission()
    if (now === last) return
    last = now
    listener(now)
  }
  window.addEventListener('focus', onFocus)
  return () => window.removeEventListener('focus', onFocus)
}

interface NoticeBase {
  askedAt: number
  title: string
  /** Absent for a general task or conversation. */
  project?: string
}

/** A task's question, or a project session's or general conversation's (T16.23, Q-057 A). */
export type QuestionNotice =
  | (NoticeBase & { taskId: string; sessionId?: undefined })
  | (NoticeBase & { sessionId: string; taskId?: undefined; /** The request's line (C-NOTE-2). */ line?: string })

/**
 * How long a tab waits for the other tabs' claims before it decides whether its token is the lowest. Known limit: a tab
 * that hears the event more than this late may show a second notification.
 */
export const CLAIM_WINDOW_MS = 300

const CHANNEL = 'cc-question-notifications'
const tabId = crypto.randomUUID()

let channel: BroadcastChannel | undefined
/** Questions this tab already decided on, so a repeated event never shows twice. */
const decided = new Set<string>()
const claims = new Map<string, { tokens: Set<string>; own: boolean; show?: () => void }>()

const keyOf = (notice: QuestionNotice) => `${notice.taskId ?? `session:${notice.sessionId}`}|${notice.askedAt}`

/** C-NOTE-2 for a session: "‹title› · ‹project or General› — ‹request line›". A task keeps "‹title› · ‹project›". */
function bodyOf(notice: QuestionNotice): string {
  if (notice.sessionId === undefined) return notice.project ? `${notice.title} · ${notice.project}` : notice.title
  const head = `${notice.title} · ${notice.project ?? 'General'}`
  return notice.line ? `${head} — ${notice.line}` : head
}

/** Decides at the end of the window: the tab with the lowest token shows the notification. */
function startWindow(key: string) {
  const claim = claims.get(key)!
  setTimeout(() => {
    claims.delete(key)
    decided.add(key)
    if (claim.own && [...claim.tokens].every((token) => token >= tabId)) claim.show?.()
  }, CLAIM_WINDOW_MS)
}

/** Starts hearing the other tabs' claims. A tab calls it as soon as it opens, so it never misses the first claim of a question. */
export function listenForClaims(): BroadcastChannel | undefined {
  if (channel || typeof BroadcastChannel === 'undefined') return channel
  channel = new BroadcastChannel(CHANNEL)
  channel.onmessage = (e: MessageEvent<{ key?: unknown; tab?: unknown }>) => {
    const { key, tab } = e.data ?? {}
    if (typeof key !== 'string' || typeof tab !== 'string' || tab === tabId || decided.has(key)) return
    const known = claims.get(key)
    const claim = known ?? { tokens: new Set<string>(), own: false }
    claim.tokens.add(tab)
    if (!known) {
      claims.set(key, claim)
      startWindow(key)
    }
  }
  return channel
}

/**
 * Shows "Claude needs an answer" for this question if the switch is On (and, in a browser, the permission is granted) and
 * this tab wins among the tabs that heard it. `onClick` runs when Juan clicks the notification, after the window is focused.
 */
export function notifyQuestion(notice: QuestionNotice, onClick: () => void): void {
  if (!switchedOn() || (!inApp() && permission() !== 'granted')) return
  const key = keyOf(notice)
  if (decided.has(key)) return
  const show = () => {
    const shown = new Notification('Claude needs an answer', { body: bodyOf(notice), tag: key })
    shown.onclick = () => {
      window.focus()
      // The app's window.focus() leaves a minimised window minimised; main restores it (T14.05). The harness has no `window.cc`.
      void (window as { cc?: { focusWindow?: () => Promise<void> } }).cc?.focusWindow?.().catch(() => {})
      shown.close()
      onClick()
    }
  }
  const known = claims.get(key)
  const claim = known ?? { tokens: new Set<string>(), own: true }
  claim.own = true
  claim.show = show
  if (!known) {
    claims.set(key, claim)
    startWindow(key)
  }
  listenForClaims()?.postMessage({ key, tab: tabId })
}
