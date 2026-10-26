import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { fileBackend } from '../store/backend.ts'
import { openStore } from '../store/store.ts'
import { createImporter } from './import.ts'

const root = tempFolder('cc-import-perf-')
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

describe('project import timing', () => {
  it('T05.01 scans 2,000 transcripts again in under 200 ms thanks to the mtime cache', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const folders = Array.from({ length: 20 }, (_, i) => {
      const dir = path.join(root, 'work', `project-${i}`)
      mkdirSync(dir, { recursive: true })
      return dir
    })
    for (let i = 0; i < 2000; i++) {
      const dir = path.join(root, 'claude', 'projects', `enc-${i % 20}`)
      mkdirSync(dir, { recursive: true })
      const cwd = folders[i % 20]!
      writeFileSync(path.join(dir, `s-${i}.jsonl`), [JSON.stringify({ type: 'permission-mode' }), JSON.stringify({ type: 'user', cwd, message: { content: 'x'.repeat(2000) } })].join('\n') + '\n')
    }
    const store = await openStore(fileBackend(path.join(root, 'data')))
    const importer = createImporter({ claudeHome: path.join(root, 'claude'), dataDir: path.join(root, 'data'), store, classify: () => undefined })
    const first = Date.now()
    await importer.run()
    const firstMs = Date.now() - first
    expect(store.get().projects).toHaveLength(20)
    const second = Date.now()
    await importer.run()
    const secondMs = Date.now() - second
    console.log(`first scan ${firstMs} ms, second scan ${secondMs} ms`)
    expect(secondMs).toBeLessThan(200)
    await store.close()
  }, 60_000)
})
