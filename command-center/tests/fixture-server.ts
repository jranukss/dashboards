import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import path from 'node:path'
import type { Store } from '../shared/model.ts'
import { freePort } from './port.ts'
import { waitForStart } from './start-wait.ts'

const script = path.resolve(import.meta.dirname, 'fixtures/dev-fixtures.mjs')

/** Runs `npm run dev:fixtures -- --port N --store <name>` as the script does, with an IPC channel so the test can stop it. `env` adds variables for the server (CC_FOLDER_PICK_RESULT). `onPort` starts it again where an earlier one stopped. */
export async function startFixtureServer(name: string, onPort?: number, env: Record<string, string> = {}) {
  const port = onPort ?? (await freePort())
  const child: ChildProcess = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', script, '--port', String(port), '--store', name], {
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: { ...process.env, ...env },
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
  /** The file the opener appends what it would have opened to (CC_OPENER_LOG), as the script prints it. */
  const openerLog = () => /Opener log \(CC_OPENER_LOG\)\s+(.+)/.exec(out)?.[1].trim() ?? ''
  /** The Claude home (CC_CLAUDE_HOME) and the data folder (CC_DATA) the server runs on, as the script prints them. */
  const printed = (line: RegExp) => line.exec(out)?.[1]?.replace(/\s+\((--store \w+|empty)\)\s*$/, '').trim() ?? ''
  const claudeHome = () => printed(/\(CC_CLAUDE_HOME\)\s+(.+)/)
  const dataDir = () => printed(/\(CC_DATA\)\s+(.+)/)
  return { url, state, out: () => out, openerLog, claudeHome, dataDir, stop }
}
