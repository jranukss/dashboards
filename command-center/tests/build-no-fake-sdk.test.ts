/**
 * CR15.03-01: the scripted fake SDK must never be in a packaged app. `loadQuery` (server/claude/sdk/query.ts) imports
 * it behind `__CC_FAKE_SDK__`, which electron.vite.config.ts sets false for a plain build. This bundles the chat session
 * manager, the module that imports `loadQuery`, with the main process's own build settings, and fails when the plain
 * bundle holds the fake. The same build with `CC_BUNDLE_FAKE_SDK=1` (what `e2e:app` makes) must hold it, or the check
 * would pass on a build that never looks.
 */
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { resolveConfig } from 'electron-vite'
import { build } from 'vite'
import { afterAll, expect, test } from 'vitest'

const root = path.join(import.meta.dirname, '..')
const entry = path.join(root, 'server', 'claude', 'sdk', 'manager.ts')
const folders: string[] = []
const saved = { NODE_ENV: process.env.NODE_ENV, CC_BUNDLE_FAKE_SDK: process.env.CC_BUNDLE_FAKE_SDK }

afterAll(async () => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })))
})

/** What `electron-vite build` would make of the manager for the main process, as a list of files and their text. */
async function bundle(bundleFake: boolean): Promise<Array<{ file: string; text: string }>> {
  // Vitest sets NODE_ENV=test; build as `npm run app:build` does.
  process.env.NODE_ENV = 'production'
  if (bundleFake) process.env.CC_BUNDLE_FAKE_SDK = '1'
  else delete process.env.CC_BUNDLE_FAKE_SDK
  const outDir = await mkdtemp(path.join(tmpdir(), 'cc-fakesdk-build-'))
  folders.push(outDir)
  const { config } = await resolveConfig({ root, configFile: path.join(root, 'electron.vite.config.ts'), mode: 'production', logLevel: 'silent' }, 'build')
  // The main process's `define` (the flag) is what decides; electron-vite's own plugins need the app's entries, which this bundle does not have.
  const define = config?.main?.define
  expect(define, 'the main build defines __CC_FAKE_SDK__').toHaveProperty('__CC_FAKE_SDK__')
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    define,
    build: { outDir, emptyOutDir: true, ssr: entry, target: 'node22', rolldownOptions: { output: { format: 'es', entryFileNames: '[name].js' } } },
  })
  const files = (await readdir(outDir, { recursive: true })).filter((f) => f.endsWith('.js'))
  return Promise.all(files.map(async (file) => ({ file, text: await readFile(path.join(outDir, file), 'utf8') })))
}

test('T15.04 a plain build bundle has no fake SDK chunk and no #scenario text (negative)', async () => {
  const files = await bundle(false)
  expect(files.some(({ text }) => text.includes('createChatManager'))).toBe(true)
  for (const { file, text } of files) {
    expect(file, 'a fake-sdk chunk').not.toMatch(/fake-sdk/)
    expect(text, file).not.toContain('#scenario')
    expect(text, file).not.toContain('fake-sdk')
  }
}, 120_000)

test('T15.04 the build e2e:app makes (CC_BUNDLE_FAKE_SDK=1) does hold the fake, so the check above can fail', async () => {
  const files = await bundle(true)
  expect(files.some(({ file }) => /fake-sdk/.test(file))).toBe(true)
  expect(files.some(({ text }) => text.includes('#scenario'))).toBe(true)
}, 120_000)
