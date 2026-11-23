/**
 * The helper's own log, `data/logs/host.log` (ADR-020): it has no console, so what it did at start and why it
 * stopped is written here, rotated at 1 MB like the server log. Lines never carry the token or any note text.
 */
import path from 'node:path'
import { logTo } from './log.ts'
import type { Hello } from './control.ts'

export const HOST_LOG_NAME = 'host.log'

export const hostLogPath = (dataDir: string): string => path.join(dataDir, 'logs', HOST_LOG_NAME)

export function logHost(dataDir: string, message: string): Promise<void> {
  return logTo(dataDir, HOST_LOG_NAME, 'host', message)
}

/** The line written when the helper is ready: version, pid and port. The token is left out on purpose. */
export function startLine({ version, pid, port }: Pick<Hello, 'version' | 'pid' | 'port'>): string {
  return `helper started: version ${version}, pid ${pid}, port ${port}`
}
