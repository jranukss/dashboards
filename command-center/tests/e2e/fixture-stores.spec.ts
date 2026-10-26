import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Store } from '../../shared/model.ts'
import { freePort } from '../port.ts'
import { START_TIMEOUT_MS, waitForStart } from '../start-wait.ts'

// A slow start is allowed START_TIMEOUT_MS, so a test may take longer than Playwright's 30 s default.
test.describe.configure({ timeout: START_TIMEOUT_MS + 60_000 })

const script = path.resolve(import.meta.dirname, '../fixtures/dev-fixtures.mjs')

/** Runs `npm run dev:fixtures -- --port N --store <name>` as the script does, with an IPC channel so the test can stop it. */
async function startStore(name: string) {
  const port = await freePort()
  const child: ChildProcess = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', script, '--port', String(port), '--store', name], {
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  })
  let out = ''
  child.stdout!.on('data', (d) => (out += d))
  child.stderr!.on('data', (d) => (out += d))
  let gone = false
  const exited = new Promise<void>((resolve) =>
    child.on('exit', () => {
      gone = true
      resolve()
    }),
  )
  const url = `http://127.0.0.1:${port}`
  try {
    await waitForStart(
      async () => (await fetch(`${url}/api/health`).catch(() => undefined))?.ok ?? false,
      () => gone,
      () => out,
    )
  } catch (err) {
    child.kill()
    await exited
    throw err
  }
  const state = async () => ((await (await fetch(`${url}/api/state`)).json()) as { store: Store }).store
  const stop = async () => {
    child.disconnect()
    await exited
  }
  return { state, out: () => out, stop }
}

test('T02.08 dev:fixtures --store default exposes the fixture ids in /api/state', async () => {
  const run = await startStore('default')
  try {
    const store = await run.state()
    expect(store.projects.map((p) => p.id)).toEqual(['p-playground', 'p-dashboards', 'p-acme', 'p-oldsite'])
    expect(store.tasks.map((t) => t.id).sort()).toEqual(
      [
        't-onboarding', 't-login-copy', 't-long-title', 't-overdue', 't-working', 't-waiting', 't-needs-input', 't-review-1', 't-review-2', 't-review-3', 't-done-today', 't-done-old',
        't-dash-review', 't-dash-due-today', 't-old-stopped', 't-old-pending', 't-kevin', 't-steven', 't-general-done',
      ].sort(),
    )
    const today = new Date()
    const iso = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n).toLocaleDateString('en-CA')
    const due = (id: string) => store.tasks.find((t) => t.id === id)!.due
    expect([due('t-overdue'), due('t-onboarding')]).toEqual([iso(-1), iso(1)])
    expect(store.notebooks[0].clients).toHaveLength(5)

    const playground = store.projects[0].folder
    expect(existsSync(playground)).toBe(true)
    expect(existsSync(path.join(playground, 'CLAUDE.md'))).toBe(false)
    expect(existsSync(store.projects[2].folder)).toBe(false)
    expect(run.out()).toContain('project p-acme')
    expect(run.out()).toContain('task    t-kevin')
  } finally {
    await run.stop()
  }
})

test('T02.08 dev:fixtures --store empty and big, and removes its temp folders when it stops', async () => {
  const empty = await startStore('empty')
  try {
    const store = await empty.state()
    expect([store.projects.length, store.tasks.length, store.notebooks[0].clients.length]).toEqual([0, 0, 0])
  } finally {
    await empty.stop()
  }
  const big = await startStore('big')
  let projectFolder = ''
  try {
    const store = await big.state()
    expect([store.projects.length, store.tasks.length, store.tasks.filter((t) => t.session).length]).toEqual([50, 500, 30])
    projectFolder = store.projects[0].folder
    expect(existsSync(projectFolder)).toBe(true)
  } finally {
    await big.stop()
  }
  expect(existsSync(projectFolder)).toBe(false)
})

test('T01.13 a dev:fixtures that never starts fails with its own output (negative)', async () => {
  await expect(startStore('nope')).rejects.toThrow(/exited\.[\s\S]*unknown store "nope"/)
})

test('T02.08 dev:fixtures refuses an unknown store (negative)', async () => {
  const child = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', script, '--port', String(await freePort()), '--store', 'nope'])
  let err = ''
  child.stderr.on('data', (d) => (err += d))
  const code = await new Promise((resolve) => child.on('exit', resolve))
  expect(code).toBe(1)
  expect(err).toContain('unknown store "nope"')
})
