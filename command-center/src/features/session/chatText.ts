/** "Worked for 2 min 14 s" (C-CHAT-3): seconds up to a minute, then minutes and seconds, then hours and minutes. */
export function durationText(ms: number): string {
  if (ms < 1000) return 'under 1 s'
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return seconds % 60 ? `${minutes} min ${seconds % 60} s` : `${minutes} min`
  return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${Math.floor(minutes / 60)} h`
}

/** The reasons Claude gives when a plan's limit stops it. */
const LIMIT = /usage limit|rate limit|limit reached|hit your limit/i

const GENERIC = 'Claude stopped with an error.'

/** C-CHAT-6, or C-CHAT-7 when the reason is a usage limit (Claude's own limit text, and no promise to retry). */
export function errorLine(reason: string | undefined): string {
  const bare = (reason ?? GENERIC).trim().replace(/\.+$/, '')
  if (LIMIT.test(bare)) return `Claude stopped: ${bare}. It doesn't retry on its own.`
  if (`${bare}.` === GENERIC) return `${GENERIC} Send a message to continue.`
  return `Claude stopped with an error: ${bare}. Send a message to continue.`
}

/** C-CHAT-15: why the box and the cards cannot send while the helper is out of reach. */
export const HELPER_UNREACHABLE = "Can't send right now: Command Center is reconnecting to its background helper."
