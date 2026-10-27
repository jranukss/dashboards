import { useConnection, useLoadedAt } from '../data/cache.ts'
import { Banner } from '../ds/organisms/Banner'

/** HH:MM on the 24-hour clock, in the computer's time zone. */
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

/** The warning at the top of every page while the server is down (home.md, Store unreachable). No Close: it ends when the server is back. */
export function ConnectionBanner() {
  const connection = useConnection()
  const loadedAt = useLoadedAt()
  if (connection !== 'unreachable') return null
  return <Banner tone="warning">{`Can't reach Command Center's server.${loadedAt === undefined ? '' : ` Showing the last data loaded at ${clock(loadedAt)}.`}`}</Banner>
}
