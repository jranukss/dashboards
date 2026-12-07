import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { connectTerminal } from '../../src/data/terminal.ts'
import { STUB_CLAUDE, tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import { switchToTerminal } from './view.ts'
import { waitForExit } from './launchEnv.ts'
import type { Store } from '../../shared/model.ts'

// T17.05: the helper itself runs with ELECTRON_RUN_AS_NODE=1, and no `claude` it starts may inherit it (VS Code run from a
// `claude` would start as Node). The stub records whether it sees the variable (CC_STUB_ENV_LOG, one line per start).
test.setTimeout(120_000)

/** What each start of the stub recorded. */
const recorded = (file: string): Array<{ runAsNode: boolean }> => {
  try {
    return readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))
  } catch {
    return []
  }
}

test('T17.05 chat and terminal claude see no ELECTRON_RUN_AS_NODE (AC 2)', async () => {
  const spare = tempFolder('cc-env-')
  const envLog = path.join(spare, 'env.jsonl')
  const app = await launchApp({ store: 'default', env: { CC_FAKE_SDK_PROCESS: STUB_CLAUDE, CC_STUB_ENV_LOG: envLog } })
  try {
    // Chat: the fake SDK starts the stub through the app's own spawner.
    const created = await fetch(`http://127.0.0.1:${app.helperPort}/api/sessions`, {
      method: 'POST',
      headers: { origin: `http://127.0.0.1:${app.helperPort}`, 'content-type': 'application/json' },
      body: JSON.stringify({ owner: { kind: 'task', taskId: 't-login-copy' }, prompt: 'Fix the copy #scenario:slow' }),
    })
    expect(created.status, await created.clone().text()).toBe(201)
    const { sessionId } = (await created.json()) as { sessionId: string }
    await expect.poll(() => recorded(envLog), { message: 'the chat stub started' }).toHaveLength(1)
    expect(recorded(envLog)).toEqual([{ runAsNode: false }])
    // The slow stub never ends on its own: end it here, so nothing is left for `app.stop()` to find.
    const state = (await (await fetch(`http://127.0.0.1:${app.helperPort}/api/state`, { headers: { origin: `http://127.0.0.1:${app.helperPort}` } })).json()) as { store: Store }
    const chatPid = state.store.sessions.find((s) => s.id === sessionId)!.pid!
    process.kill(chatPid)
    await waitForExit(chatPid, 5_000)

    // Terminal: the PTY manager starts the stub in a pseudo-terminal.
    await switchToTerminal(app, 's-play-1')
    const terminal = connectTerminal('s-play-1', { baseUrl: `ws://127.0.0.1:${app.helperPort}`, token: app.helperToken })
    let ended = false
    terminal.onExit(() => (ended = true))
    terminal.open(100, 30)
    await expect.poll(() => recorded(envLog), { message: 'the terminal stub started' }).toHaveLength(2)
    expect(recorded(envLog)).toEqual([{ runAsNode: false }, { runAsNode: false }])
    terminal.send('/exit\r')
    await expect.poll(() => ended, { message: 'the terminal ended' }).toBe(true)
    terminal.close()
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})
