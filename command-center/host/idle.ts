/**
 * The helper's idle exit (ADR-020): nothing runs forever for nothing. After `idleMs` with no window connected
 * (no event stream open), no Claude process alive, no paused message held and no prompt waiting for an answer, `onIdle` is called once. Anything that shows up in
 * between starts the wait over.
 */
export const IDLE_MS = 10 * 60_000

export interface IdleOptions {
  idleMs: number
  /** Event streams open now. */
  clients: () => number
  /** Claude processes alive now. Reading their start times takes a moment, so it may answer late; checks never overlap. */
  processes: () => number | Promise<number>
  /** Paused messages and pending prompts Juan has not dealt with: they live as long as the helper, so it stays up for them (T15.10, T20.04). */
  held: () => number
  onIdle: () => void
  /** How often the state is looked at (default: a quarter of `idleMs`, at most a second). */
  checkMs?: number
}

/** Starts watching; the returned function stops it. */
export function watchIdle({ idleMs, clients, processes, held, onIdle, checkMs = Math.min(1000, idleMs / 4) }: IdleOptions): () => void {
  let idleSince = Date.now()
  let checking = false
  let stopped = false
  async function check() {
    // The cheap facts first: the count of processes is only read when nothing else says the helper is busy.
    const busy = clients() > 0 || held() > 0 || (await processes()) > 0
    if (stopped) return
    if (busy) idleSince = Date.now()
    else if (Date.now() - idleSince >= idleMs) {
      stopped = true
      clearInterval(timer)
      onIdle()
    }
  }
  const timer = setInterval(() => {
    if (checking) return
    checking = true
    void check().finally(() => (checking = false))
  }, checkMs)
  timer.unref()
  return () => {
    stopped = true
    clearInterval(timer)
  }
}

/** `CC_HOST_IDLE_MS` (tests and QA), else ten minutes. */
export function idleMsFromEnv(env: NodeJS.ProcessEnv = process.env): number {
  const given = /^\d+$/.test(env.CC_HOST_IDLE_MS ?? '') ? Number(env.CC_HOST_IDLE_MS) : 0
  return given > 0 ? given : IDLE_MS
}
