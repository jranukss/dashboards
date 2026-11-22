import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { HOOK_EVENTS, MARKER, hookCommand, scriptFile, settingsFile } from '../../server/claude/hooks/install.ts'
import { askStop, controlPath } from '../../server/host/control.ts'
import { findBash } from '../bash.ts'
import { appUnderTest } from './app.ts'
import type { App } from './launch.ts'
import { waitForExit } from './launchEnv.ts'

// T14.06: the helper installs Claude's hooks on its first start, through the app's executable run as Node. Every
// test runs on its own fixture Claude home (`CC_CLAUDE_HOME`), never the real one. `electron` resolves to the
// path of the Electron executable, which is what the helper's `process.execPath` is.
const electronPath = createRequire(import.meta.url)('electron') as string
const bash = findBash()
const app = appUnderTest()

const PAYLOAD = JSON.stringify({ hook_event_name: 'SessionStart', session_id: 'fx-working-0000', cwd: 'C:/fixture' })
const RUNS = 10

type Settings = { hooks?: Record<string, { hooks: { command: string }[] }[]> }

/** Waits for the helper's first-run install, then returns the command of our entry of each event. */
async function installedCommands(a: App): Promise<Record<string, string[]>> {
  const file = settingsFile(a.env.CC_CLAUDE_HOME!)
  await expect.poll(() => existsSync(file) && readFileSync(file, 'utf8').includes(MARKER), { timeout: 15_000 }).toBe(true)
  const settings = JSON.parse(readFileSync(file, 'utf8')) as Settings
  return Object.fromEntries(HOOK_EVENTS.map((event) => [event, (settings.hooks?.[event] ?? []).flatMap((e) => e.hooks.map((h) => h.command)).filter((c) => c.includes(MARKER))]))
}

/** Runs `command` the way Claude does: through bash, the payload on stdin. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]!
}

function runHook(command: string): Promise<{ code: number | null; stdout: string; ms: number }> {
  return new Promise((resolve, reject) => {
    const started = performance.now()
    const child = spawn(bash!, ['-c', command], { stdio: ['pipe', 'pipe', 'ignore'] })
    let stdout = ''
    child.stdout.on('data', (d) => (stdout += d))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, stdout, ms: performance.now() - started }))
    child.stdin.end(PAYLOAD)
  })
}

const serverLog = (a: App) => {
  const file = path.join(a.dataDir, 'logs', 'server.log')
  return existsSync(file) ? readFileSync(file, 'utf8') : ''
}

test.skip(!bash, 'T14.06 runs the hook command through Git Bash or sh: none found')

test('T14.06 the installed command names the app executable and, run with a SessionStart payload, reaches /api/hooks', async () => {
  const commands = await installedCommands(app())
  const expected = hookCommand(electronPath, scriptFile(app().dataDir), true)
  for (const event of HOOK_EVENTS) expect(commands[event], event).toEqual([expected])
  expect(expected.startsWith('ELECTRON_RUN_AS_NODE=1 "')).toBe(true)

  const times: number[] = []
  for (let n = 0; n < RUNS; n++) {
    const run = await runHook(expected)
    expect(run).toMatchObject({ code: 0, stdout: '' })
    times.push(Math.round(run.ms))
  }
  console.log(`T14.06 AC 4, helper running: ${times.join(' ')} ms`)
  expect(median(times), 'the median run exits within 1 s').toBeLessThan(1000)
  await expect.poll(() => serverLog(app()).includes('[hooks] SessionStart fx-worki')).toBe(true)
})

test('T14.06 with no helper running the hook command still exits 0 within 1 s', async () => {
  const [command] = (await installedCommands(app())).SessionStart
  await app().quit()
  await askStop(controlPath(app().dataDir, app().env), 1000)
  expect(await waitForExit(app().helperPid, 5000), 'the helper stopped').toBe(true)
  const times: number[] = []
  for (let n = 0; n < RUNS; n++) {
    const run = await runHook(command!)
    expect(run).toMatchObject({ code: 0, stdout: '' })
    times.push(Math.round(run.ms))
  }
  console.log(`T14.06 AC 5, no helper: ${times.join(' ')} ms`)
  expect(median(times), 'the median run exits within 1 s').toBeLessThan(1000)
})
