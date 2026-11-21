/**
 * The helper's idle exit (ADR-020): nothing runs forever for nothing. After `idleMs` with no window connected
 * (no event stream open), no Claude process alive and no paused message held, `onIdle` is called once. Anything that shows up in
 * between starts the wait over.
 */
export const IDLE_MS = 10 * 60_000

export interface IdleOptions {
  idleMs: number
  /** Event streams open now. */
  clients: () => number
  /** Claude processes alive now. */
  processes: () => number
  /** Paused messages Juan has not dealt with: they live as long as the helper, so it stays up for them (T15.10). */
  held: () => number
  onIdle: () => void
  /** How often the state is looked at (default: a quarter of `idleMs`, at most a second). */
  checkMs?: number
}

/** Starts watching; the returned function stops it. */
export function watchIdle({ idleMs, clients, processes, held, onIdle, checkMs = Math.min(1000, idleMs / 4) }: IdleOptions): () => void {
  let idleSince = Date.now()
  const timer = setInterval(() => {
    if (clients() > 0 || processes() > 0 || held() > 0) idleSince = Date.now()
    else if (Date.now() - idleSince >= idleMs) {
      clearInterval(timer)
      onIdle()
    }
  }, checkMs)
  timer.unref()
  return () => clearInterval(timer)
}

/** `CC_HOST_IDLE_MS` (tests and QA), else ten minutes. */
export function idleMsFromEnv(env: NodeJS.ProcessEnv = process.env): number {
  const given = /^\d+$/.test(env.CC_HOST_IDLE_MS ?? '') ? Number(env.CC_HOST_IDLE_MS) : 0
  return given > 0 ? given : IDLE_MS
}
