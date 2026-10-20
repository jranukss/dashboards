import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { build } from 'vite'
import { afterAll, expect, test } from 'vitest'

const root = path.join(import.meta.dirname, '..')
let outDir: string | undefined
const nodeEnv = process.env.NODE_ENV

afterAll(async () => {
  process.env.NODE_ENV = nodeEnv
  if (outDir) await rm(outDir, { recursive: true, force: true })
})

test('T03.01 the production build has no /__ds gallery (negative)', async () => {
  // Vitest sets NODE_ENV=test, which would make import.meta.env.DEV true; build as `npm run build` does.
  process.env.NODE_ENV = 'production'
  outDir = await mkdtemp(path.join(tmpdir(), 'cc-build-'))
  await build({ root, configFile: path.join(root, 'vite.config.ts'), mode: 'production', logLevel: 'silent', build: { outDir, emptyOutDir: true } })
  const files = (await readdir(outDir, { recursive: true })).filter((f) => /\.(js|css|html)$/.test(f))
  expect(files.some((f) => f.endsWith('.js'))).toBe(true)
  for (const file of files) {
    const text = await readFile(path.join(outDir, file), 'utf8')
    expect(text, file).not.toContain('__ds')
    expect(text, file).not.toContain('ds-gallery')
    expect(text, file).not.toContain('Design system')
  }
}, 60_000)
