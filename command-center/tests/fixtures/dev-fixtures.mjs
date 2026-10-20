/**
 * `npm run dev:fixtures -- --port N [--store <name>]`: the dev server on fixture data only (R-Q-3).
 * Makes fresh temp copies of the fixture Claude folders, starts `vite --port N --strictPort` with
 * the CC_ variables pointing at them, prints every path and writes them to
 * `test-results/fixture-env.json` for `npm run fixture:sim`. `--store` is accepted and ignored
 * until T02.08 adds the named stores; the data folder starts empty. Runs with type stripping on,
 * because it imports sandbox.ts.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { withFixtureEnv } from './sandbox.ts'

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

const fixture = withFixtureEnv()
const url = `http://127.0.0.1:${port}`
const sim = 'npm run fixture:sim -- <transcript id> <work|ask|needs-input|finish|stall>'
const envFile = path.join(appRoot, 'test-results', 'fixture-env.json')
mkdirSync(path.dirname(envFile), { recursive: true })
writeFileSync(envFile, JSON.stringify({ url, port, store: store ?? null, sim, ...fixture }, null, 2) + '\n')

const rows = [
  ['Data folder (CC_DATA)', fixture.dataDir + (store ? `  (--store ${store} is ignored until T02.08; data starts empty)` : '')],
  ['Claude home (CC_CLAUDE_HOME)', fixture.claudeHome],
  ['Desktop app data (CC_CLAUDE_DESKTOP)', fixture.desktop],
  ['Stub claude (CC_CLAUDE_BIN)', fixture.stub],
  ['Opener log (CC_OPENER_LOG)', fixture.openerLog],
  ['Sandbox project', fixture.projectDir],
  ['Simulate Claude', sim],
  ['All of this is in', envFile],
]
console.log(`Command Center on fixture data: ${url}`)
for (const [label, value] of rows) console.log(`  ${label.padEnd(38)}${value}`)

const vite = path.join(appRoot, 'node_modules', 'vite', 'bin', 'vite.js')
const child = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], {
  cwd: appRoot,
  stdio: 'inherit',
  env: { ...process.env, ...fixture.env, CC_PORT: String(port) },
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
