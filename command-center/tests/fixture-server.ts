import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import path from 'node:path'
import { expect } from '@playwright/test'
import type { Store } from '../shared/model.ts'
import { freePort } from './port.ts'

const script = path.resolve(import.meta.dirname, 'fixtures/dev-fixtures.mjs')

/** Runs `npm run dev:fixtures -- --port N --store <name>` as the script does, with an IPC channel so the test can stop it. */
export async function startFixtureServer(name: string) {
  const port = await freePort()
  const child: ChildProcess = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', script, '--port', String(port), '--store', name], {
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  })
  let out = ''
  child.stdout!.on('data', (d) => (out += d))
  child.stderr!.on('data', (d) => (out += d))
  const exited = new Promise<void>((resolve) => child.on('exit', () => resolve()))
  const url = `http://127.0.0.1:${port}`
  await expect
    .poll(async () => (await fetch(`${url}/api/health`).catch(() => undefined))?.ok ?? false, { timeout: 60_000, message: 'dev:fixtures did not start' })
    .toBe(true)
  const state = async () => ((await (await fetch(`${url}/api/state`)).json()) as { store: Store }).store
  const stop = async () => {
    child.disconnect()
    await exited
  }
  return { url, state, out: () => out, stop }
}
