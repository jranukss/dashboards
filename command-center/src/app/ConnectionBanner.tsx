import { useConnection, useLoadedAt } from '../data/cache.ts'
import { Banner } from '../ds/organisms/Banner'

/** HH:MM on the 24-hour clock, in the computer's time zone. */
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

/** True in the desktop app, whose preload exposes `window.cc`; false in a browser (the test harness). */
const inApp = () => (window as { cc?: unknown }).cc !== undefined

/**
 * The warning at the top of every page while the server is down (home.md, Store unreachable). No Close: it ends when the server is back.
 * In the app the server is the background helper, which main starts again: C-HLP-15 instead of v1's words (T20.02).
 */
export function ConnectionBanner() {
  const connection = useConnection()
  const loadedAt = useLoadedAt()
  if (connection !== 'unreachable') return null
  const since = loadedAt === undefined ? '' : ` Showing the last data loaded at ${clock(loadedAt)}.`
  return <Banner tone="warning">{inApp() ? `Reconnecting to the background helper…${since}` : `Can't reach Command Center's server.${since}`}</Banner>
}
