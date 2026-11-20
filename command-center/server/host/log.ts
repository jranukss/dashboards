/**
 * The server log (architecture §7): one line per event of a background job in `data/logs/server.log`,
 * so a problem is found in a file instead of lost. Lines carry folder paths and error codes or
 * messages, never transcript text or note contents.
 */
import { appendFile, mkdir, rename, stat } from 'node:fs/promises'
import path from 'node:path'

export const SERVER_LOG_NAME = 'server.log'
/** The log moves to `server.log.1` once it reaches this size. */
export const SERVER_LOG_MAX_BYTES = 1_000_000

/** Appends are queued so two jobs logging together never interleave their rotation. */
let queue: Promise<void> = Promise.resolve()

/** Adds `<ISO time> [<job>] <message>` to the log under `dataDir` and to the console, rotating first when the log is full. Never rejects: a log problem must not stop a job. */
export function logServer(dataDir: string, job: string, message: string): Promise<void> {
  return logTo(dataDir, SERVER_LOG_NAME, job, message)
}

/** `logServer` into another file of the logs folder (the helper's `host.log`, T20.01), with the same rotation at the same size. */
export function logTo(dataDir: string, fileName: string, job: string, message: string): Promise<void> {
  const line = `${new Date().toISOString()} [${job}] ${message.replace(/\s*[\r\n]+\s*/g, ' ')}`
  console.warn(line)
  const next = queue.then(() => write(dataDir, fileName, line)).catch(() => {})
  queue = next
  return next
}

async function write(dataDir: string, fileName: string, line: string): Promise<void> {
  const dir = path.join(dataDir, 'logs')
  const file = path.join(dir, fileName)
  await mkdir(dir, { recursive: true })
  const size = await stat(file).then(
    (s) => s.size,
    () => 0,
  )
  if (size >= SERVER_LOG_MAX_BYTES) await rename(file, `${file}.1`)
  await appendFile(file, line + '\n')
}
