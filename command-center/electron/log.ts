/**
 * Main's own log, `data/logs/app.log` (T20.08): what the main process did that the helper's `host.log` does not say, such as a tray menu handler that threw.
 * Rotated at 1 MB like the server and helper logs. Lines carry messages of errors, never note contents or the token.
 */
import { logTo } from '../server/host/log.ts'

export const APP_LOG_NAME = 'app.log'

/** Adds one line to the log under `dataDir`. Never rejects: a log problem must not stop the app. */
export function logApp(dataDir: string, message: string): Promise<void> {
  return logTo(dataDir, APP_LOG_NAME, 'app', message)
}
