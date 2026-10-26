/** How long a `dev:fixtures` child gets to answer `/api/health` on a loaded machine (T01.13), and how often it is asked. */
export const START_TIMEOUT_MS = 120_000
export const START_POLL_MS = 500
const TAIL_LINES = 40

export const lastLines = (output: string, count = TAIL_LINES) => output.trimEnd().split('\n').slice(-count).join('\n')

/**
 * Waits until `isUp` says yes. Gives up when `exited` says the child is gone or `timeoutMs` passes, with
 * the child's last output lines in the message so a real startup failure shows (CR T03.16).
 */
export async function waitForStart(isUp: () => Promise<boolean>, exited: () => boolean, output: () => string, timeoutMs = START_TIMEOUT_MS, pollMs = START_POLL_MS): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    if (await isUp()) return
    const gone = exited()
    if (gone || Date.now() >= deadline) {
      throw new Error(`dev:fixtures ${gone ? 'exited' : `did not answer within ${timeoutMs / 1000} s`}. Last output:\n${lastLines(output())}`)
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs))
  }
}
