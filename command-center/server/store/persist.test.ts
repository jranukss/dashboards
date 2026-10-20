import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { STORE_FILE } from './backend.ts'
import { createSaveQueue, createStoreWriter, hashText, serializeStore } from './persist.ts'
import { emptyStore } from './store.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-persist-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * A child server that saves a 2 MB store through the real file backend over and over, printing a line
 * after each save. The parent kills it at a random moment, often in the middle of a write.
 */
const CHILD = `
import { fileBackend } from ${JSON.stringify(pathToFileURL(path.join(import.meta.dirname, 'backend.ts')).href)}
import { emptyStore } from ${JSON.stringify(pathToFileURL(path.join(import.meta.dirname, 'store.ts')).href)}
const backend = fileBackend(process.argv[2])
const tasks = Array.from({ length: 2000 }, (_, i) => ({ id: 't-' + i, title: 'Task ' + i, details: 'x'.repeat(900), status: 'pending', priority: 'none', order: i, createdAt: 1, updatedAt: 1, history: [], rev: 1 }))
for (let n = 0; ; n++) {
  tasks[0].rev = n
  await backend.save({ ...emptyStore(), tasks })
  process.stdout.write('saved ' + n + '\\n')
}
`

describe('a kill during a save (T02.02 AC 2)', () => {
  it('leaves cc-store.json parseable across 50 killed saves', { timeout: 120_000 }, async () => {
    const dataDir = path.join(root, 'killed')
    const script = path.join(root, 'child.mjs')
    writeFileSync(script, CHILD)
    let lastRev = -1
    for (let round = 0; round < 50; round++) {
      const child = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', script, dataDir], { stdio: ['ignore', 'pipe', 'pipe'] })
      let err = ''
      child.stderr.on('data', (d) => (err += d))
      const exited = new Promise((resolve) => child.once('exit', resolve))
      // Wait for the first save, then kill a random few milliseconds into the next ones.
      await new Promise<void>((resolve, reject) => {
        child.stdout.once('data', () => resolve())
        child.once('exit', () => reject(new Error(`child exited before saving: ${err}`)))
      })
      await sleep(Math.random() * 10)
      child.kill('SIGKILL')
      await exited

      const saved = JSON.parse(readFileSync(path.join(dataDir, STORE_FILE), 'utf8'))
      expect(saved.schemaVersion).toBe(4)
      expect(saved.tasks).toHaveLength(2000)
      lastRev = saved.tasks[0].rev
    }
    expect(lastRev).toBeGreaterThanOrEqual(0)
  })
})

describe('createStoreWriter', () => {
  it('writes the whole store and knows the hash of its recent writes', async () => {
    const file = path.join(root, 'writer.json')
    const writer = createStoreWriter(file)
    const texts: string[] = []
    for (let i = 0; i < 6; i++) texts.push(await writer.write({ ...emptyStore(), meta: { lastProjectId: `p-${i}` } }))
    expect(readFileSync(file, 'utf8')).toBe(texts[5])
    expect(texts[5]).toBe(serializeStore({ ...emptyStore(), meta: { lastProjectId: 'p-5' } }))
    expect(writer.isOwn(hashText(texts[5]))).toBe(true)
    expect(writer.isOwn(hashText(texts[1]))).toBe(true)
    // Only the last few count, and a hand edit never does (negative).
    expect(writer.isOwn(hashText(texts[0]))).toBe(false)
    expect(writer.isOwn(hashText('{"schemaVersion":4}'))).toBe(false)
  })
})

describe('createSaveQueue', () => {
  it('coalesces calls within the delay into one save, and never runs two saves at once', async () => {
    let running = 0
    let most = 0
    let saves = 0
    const queue = createSaveQueue(
      async () => {
        running++
        most = Math.max(most, running)
        await sleep(20)
        running--
        saves++
      },
      () => undefined,
      50,
    )
    for (let i = 0; i < 5; i++) queue.schedule()
    await sleep(120)
    expect(saves).toBe(1)
    queue.schedule()
    await queue.flush()
    queue.schedule()
    await queue.flush()
    expect(saves).toBe(3)
    expect(most).toBe(1)
  })

  it('reports a failed save and keeps saving later ones', async () => {
    const errors: unknown[] = []
    let calls = 0
    const queue = createSaveQueue(
      async () => {
        if (++calls === 1) throw new Error('disk full')
      },
      (e) => errors.push(e),
    )
    queue.schedule()
    await queue.flush()
    queue.schedule()
    await queue.flush()
    expect(calls).toBe(2)
    expect(errors).toEqual([new Error('disk full')])
  })

  it('cancel drops a save that has not started', async () => {
    let saves = 0
    const queue = createSaveQueue(async () => void saves++, () => undefined, 20)
    queue.schedule()
    queue.cancel()
    await sleep(60)
    await queue.flush()
    expect(saves).toBe(0)
  })
})
