import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { logServer, SERVER_LOG_MAX_BYTES, SERVER_LOG_NAME } from './log.ts'

let dir = ''
beforeEach(() => {
  dir = tempFolder('cc-serverlog-')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const log = () => path.join(dir, 'logs', SERVER_LOG_NAME)

describe('logServer', () => {
  it('T05.01 appends "<ISO time> [<job>] <message>" and echoes it to the console', async () => {
    await logServer(dir, 'import', 'Could not read C:\\a\\b.jsonl: EISDIR')
    await logServer(dir, 'import', 'second')
    const lines = readFileSync(log(), 'utf8').trimEnd().split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z \[import\] Could not read C:\\a\\b\.jsonl: EISDIR$/)
    expect(console.warn).toHaveBeenCalledWith(lines[0])
  })

  it('T05.01 keeps one line per message and whole lines when jobs log together', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => logServer(dir, 'import', `line ${i}\nsecond row`)))
    const lines = readFileSync(log(), 'utf8').trimEnd().split('\n')
    expect(lines).toHaveLength(20)
    for (const l of lines) expect(l).toMatch(/\[import\] line \d+ second row$/)
  })

  it('T05.01 moves a full log to server.log.1 before the next line', async () => {
    mkdirSync(path.dirname(log()), { recursive: true })
    writeFileSync(log(), 'x'.repeat(SERVER_LOG_MAX_BYTES))
    await logServer(dir, 'import', 'fresh')
    expect(statSync(`${log()}.1`).size).toBe(SERVER_LOG_MAX_BYTES)
    expect(readFileSync(log(), 'utf8')).toMatch(/\[import\] fresh\n$/)
  })

  it('T05.01 never rejects when the logs folder can not be written', async () => {
    writeFileSync(path.join(dir, 'logs'), 'a file where the folder should be')
    await expect(logServer(dir, 'import', 'lost')).resolves.toBeUndefined()
    expect(existsSync(log())).toBe(false)
  })
})
