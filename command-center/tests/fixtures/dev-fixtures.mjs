/**
 * `npm run dev:fixtures -- --port N [--store <name>]`: the dev server on fixture data only (R-Q-3).
 * Makes fresh temp copies of the fixture Claude folders, starts `vite --port N --strictPort` with
 * the CC_ variables pointing at them, prints every path and writes them to
 * `test-results/fixture-env.json` for `npm run fixture:sim`. `--store default|empty|big` copies that
 * named store (stores/, T02.08) into the data folder as cc-store.json, with its dates and folders
 * resolved now; without it the data folder starts empty. The temp folders are removed when the
 * server stops. Runs with type stripping on, because it imports sandbox.ts and stores.ts.
 * `CC_FIXTURE_CLAUDE_BIN=<path>` replaces the stub as `CC_CLAUDE_BIN` (a test of a missing CLI points it nowhere), and
 * `CC_CLAUDE_ARGS_LOG` passes through, so the stub records each call's arguments.
 * `CC_FIXTURE_STORE_FILE=<path>` copies that file over the data folder's cc-store.json as it is, unresolved: a test of a migration starts on `tests/fixtures/migrations/store-v4.json` with it (T18.06).
 * `CC_FAKE_SDK=1` is always set: chat sessions use the scripted fake SDK, and a message ends with `#scenario:<name>` to pick the script (T15.03).
 * `CC_FIXTURE_BUILT=1` runs the built server (`dist-server/main.js`, after `npm run build`) instead of vite: the production React, which the timing budgets of T13.01 are measured on.
 * `CC_FIXTURE_SETTINGS=<name>` puts `settings-json/<name>.json` in the fixture Claude home as its settings.json before the server starts, so the hooks installer meets that file (T12.05).
 */
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { FIXTURES_DIR, withFixtureEnv } from './sandbox.ts'
import { installFixtureStore, isStoreName, STORE_NAMES } from './stores.ts'

const appRoot = path.resolve(import.meta.dirname, '../..')

function option(name) {
  const i = process.argv.indexOf(name)
  return i === -1 ? undefined : process.argv[i + 1]
}

const port = Number(option('--port'))
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('usage: npm run dev:fixtures -- --port N [--store <name>]')
  process.exit(1)
}
const store = option('--store')
if (store !== undefined && !isStoreName(store)) {
  console.error(`unknown store "${store}"; use one of: ${STORE_NAMES.join(', ')}`)
  process.exit(1)
}

const fixture = withFixtureEnv()
if (process.env.CC_FIXTURE_SETTINGS) copyFileSync(path.join(FIXTURES_DIR, 'settings-json', `${path.basename(process.env.CC_FIXTURE_SETTINGS)}.json`), path.join(fixture.claudeHome, 'settings.json'))
const loaded = store ? installFixtureStore(store, fixture.dataDir, fixture.root) : undefined
if (process.env.CC_FIXTURE_STORE_FILE) copyFileSync(process.env.CC_FIXTURE_STORE_FILE, path.join(fixture.dataDir, 'cc-store.json'))
const url = `http://127.0.0.1:${port}`
const sim = 'npm run fixture:sim -- <transcript id> <work|ask|needs-input|finish|stall>'
const envFile = path.join(appRoot, 'test-results', 'fixture-env.json')
mkdirSync(path.dirname(envFile), { recursive: true })
writeFileSync(envFile, JSON.stringify({ url, port, store: store ?? null, sim, ...fixture }, null, 2) + '\n')

const rows = [
  ['Data folder (CC_DATA)', fixture.dataDir + (store ? `  (--store ${store})` : '  (empty)')],
  ['Claude home (CC_CLAUDE_HOME)', fixture.claudeHome],
  ['Stub claude (CC_CLAUDE_BIN)', fixture.stub],
  ['Opener log (CC_OPENER_LOG)', fixture.openerLog],
  ['Sandbox project', fixture.projectDir],
  ['Simulate Claude', sim],
  ['All of this is in', envFile],
]
console.log(`Command Center on fixture data: ${url}`)
for (const [label, value] of rows) console.log(`  ${label.padEnd(38)}${value}`)
if (loaded) {
  console.log(`Store "${store}": ${loaded.projects.length} projects, ${loaded.tasks.length} tasks`)
  if (loaded.tasks.length <= 50) {
    for (const p of loaded.projects) console.log(`  project ${p.id.padEnd(14)}${p.name}  ${p.folder}`)
    for (const t of loaded.tasks) console.log(`  task    ${t.id.padEnd(18)}${t.status.padEnd(9)}${t.projectId ?? 'general'}`)
  }
}

const server = process.env.CC_FIXTURE_BUILT ? [path.join(appRoot, 'dist-server', 'main.js')] : [path.join(appRoot, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(port), '--strictPort']
const child = spawn(process.execPath, server, {
  cwd: appRoot,
  stdio: 'inherit',
  // The fixture USERPROFILE is a fake folder, which stops the native folder dialog's PowerShell: hand it the real one.
  env: { ...process.env, ...fixture.env, ...(process.env.CC_FIXTURE_CLAUDE_BIN ? { CC_CLAUDE_BIN: process.env.CC_FIXTURE_CLAUDE_BIN } : {}), CC_PORT: String(port), CC_FAKE_SDK: '1', ...(process.env.USERPROFILE ? { CC_REAL_USERPROFILE: process.env.USERPROFILE } : {}) },
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
// A parent that started this with an IPC channel (the e2e smoke test) stops it by closing the channel: Windows has no signals.
process.on('disconnect', () => child.kill())
child.on('exit', (code, signal) => {
  rmSync(fixture.root, { recursive: true, force: true })
  process.exit(code ?? (signal ? 1 : 0))
})
