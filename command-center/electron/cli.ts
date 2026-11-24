/**
 * `"Command Center.exe" --stop-helper` (T20.03): stops the background helper and its Claude sessions, opens no window and
 * exits 0 either way. The installer and uninstaller run it so the helper's files can be replaced; QA and tests run it with
 * `CC_HOST_PIPE` to stop their own helper.
 */
import { stopAndWait } from './helper.ts'
import type { StopOptions } from './helper.ts'

export const STOP_FLAG = '--stop-helper'

/** How long the command waits for the pipe to go away. */
export const CLI_WAIT_MS = 10_000

export const wantsStop = (argv: readonly string[]): boolean => argv.includes(STOP_FLAG)

/** Sends `stop` and waits for the pipe to go. True when no helper is left; false when it stayed or could not be told. The command ends the same way either way. */
export async function stopHelperCommand(pipe: string, options: StopOptions = {}): Promise<boolean> {
  try {
    await stopAndWait(pipe, { waitMs: CLI_WAIT_MS, ...options })
    return true
  } catch {
    return false
  }
}
