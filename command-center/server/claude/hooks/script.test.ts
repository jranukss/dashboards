import { readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { dataFolder as dataFolderIn, runScript } from '../../../tests/hook-script.ts'
import { freePort } from '../../../tests/port.ts'
import { removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { configFile } from './install.ts'
import { HOOK_FIELDS } from './script.ts'

const root = tempFolder('cc-hook-script-')
afterAll(() => removeSandbox(root))

const fixture = readFileSync(path.join(import.meta.dirname, '../../../tests/fixtures/hooks/stop-with-text.json'), 'utf8')

const dataFolder = (name: string, port: number) => dataFolderIn(root, name, port)

interface Seen {
  headers: Record<string, string | string[] | undefined>
  raw: string
}

/** A stand-in for Command Center that keeps every request the script makes. */
async function listen(status = 204): Promise<{ port: number; seen: Seen[]; server: Server }> {
  const seen: Seen[] = []
  const server = createServer((req, res) => {
    let raw = ''
    req.on('data', (d) => (raw += d))
    req.on('end', () => {
      seen.push({ headers: req.headers, raw })
      res.statusCode = status
      res.end()
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { port: (server.address() as { port: number }).port, seen, server }
}

describe('hook script', () => {
  it('T12.04 script exits 0 with no server, no stdout', async () => {
    const dataDir = await dataFolder('no-server', await freePort())
    const run = await runScript(dataDir, fixture)
    expect(run).toMatchObject({ code: 0, stdout: '', stderr: '' })
  })

  it('T14.06 script exits 0 silently when nothing listens, with the app form of the environment', async () => {
    const dataDir = await dataFolder('nothing-listens', await freePort())
    const run = await runScript(dataDir, JSON.stringify({ hook_event_name: 'SessionStart', session_id: 'fx-working', cwd: 'C:/x' }), { ELECTRON_RUN_AS_NODE: '1' })
    expect(run).toMatchObject({ code: 0, stdout: '', stderr: '' })
  })

  it('T12.04 script sends only the picked fields', async () => {
    const { port, seen, server } = await listen()
    try {
      const dataDir = await dataFolder('picked', port)
      const run = await runScript(dataDir, fixture)
      expect(run).toMatchObject({ code: 0, stdout: '', stderr: '' })
      expect(seen).toHaveLength(1)
      const { token } = JSON.parse(readFileSync(configFile(dataDir), 'utf8')) as { token: string }
      expect(seen[0]!.headers).toMatchObject({ 'x-cc-hook-token': token, 'content-type': 'application/json', host: `127.0.0.1:${port}` })
      const sent = JSON.parse(seen[0]!.raw) as Record<string, unknown>
      const original = JSON.parse(fixture) as Record<string, unknown>
      expect(Object.keys(sent).sort()).toEqual(['cwd', 'hook_event_name', 'session_id', 'transcript_path'])
      expect(sent).toEqual({ hook_event_name: 'Stop', session_id: original.session_id, cwd: original.cwd, transcript_path: original.transcript_path })
      expect(seen[0]!.raw).not.toMatch(/FAKE-/)
      for (const key of Object.keys(sent)) expect(HOOK_FIELDS).toContain(key)
    } finally {
      server.close()
    }
  })

  it('T12.04 script sends the notification type and the source when the payload has them', async () => {
    const { port, seen, server } = await listen()
    try {
      const dataDir = await dataFolder('notification', port)
      const payload = { hook_event_name: 'Notification', session_id: 's-1', notification_type: 'permission_prompt', message: 'FAKE-MESSAGE-TEXT', source: 'startup', permission_mode: 7 }
      await runScript(dataDir, JSON.stringify(payload))
      expect(JSON.parse(seen[0]!.raw)).toEqual({ hook_event_name: 'Notification', session_id: 's-1', notification_type: 'permission_prompt', source: 'startup' })
    } finally {
      server.close()
    }
  })

  it('T17.03 script adds CC_APP_SESSION and the tool a permission prompt names, and still never the message', async () => {
    const { port, seen, server } = await listen()
    try {
      const dataDir = await dataFolder('terminal', port)
      const prompt = { hook_event_name: 'Notification', session_id: 's-1', notification_type: 'permission_prompt', message: 'Claude needs your permission to use WebFetch' }
      await runScript(dataDir, JSON.stringify(prompt), { CC_APP_SESSION: 'app-1' })
      await runScript(dataDir, JSON.stringify({ ...prompt, notification_type: 'idle_prompt' }))
      await runScript(dataDir, JSON.stringify({ ...prompt, message: 'FAKE-MESSAGE-TEXT' }))
      const [first, second, third] = seen.map((s) => JSON.parse(s.raw) as Record<string, unknown>)
      expect(first).toEqual({ hook_event_name: 'Notification', session_id: 's-1', notification_type: 'permission_prompt', cc_app_session: 'app-1', tool: 'WebFetch' })
      expect(second).not.toHaveProperty('tool')
      expect(second).not.toHaveProperty('cc_app_session')
      expect(third).not.toHaveProperty('tool')
      await runScript(dataDir, JSON.stringify({ ...prompt, message: 'Claude needs your permission to use Bash rm -rf secret-folder' + String.fromCharCode(10) + 'second line' }))
      expect(JSON.parse(seen[3]!.raw)).toMatchObject({ tool: 'Bash' })
      expect(seen.map((s) => s.raw).join('')).not.toMatch(/permission to use|FAKE-|secret-folder|second line/)
    } finally {
      server.close()
    }
  })

  it('T12.04 script exits 0 on unparsable stdin', async () => {
    const { port, seen, server } = await listen()
    try {
      const dataDir = await dataFolder('garbage', port)
      for (const stdin of ['not json {', '', 'null', '[1,2]']) {
        const run = await runScript(dataDir, stdin)
        expect(run).toMatchObject({ code: 0, stdout: '', stderr: '' })
      }
      expect(seen.every((s) => s.raw === '{}')).toBe(true)
    } finally {
      server.close()
    }
  })

  it('T12.04 script exits 0, silently, when the config is gone (hooks removed)', async () => {
    const dataDir = await dataFolder('removed', await freePort())
    rmSync(configFile(dataDir))
    expect(await runScript(dataDir, fixture)).toMatchObject({ code: 0, stdout: '', stderr: '' })
  })

  it('T12.04 script gives up on a server that never answers, exits 0 and prints nothing', async () => {
    const hang = createServer(() => undefined)
    await new Promise<void>((resolve) => hang.listen(0, '127.0.0.1', resolve))
    try {
      const dataDir = await dataFolder('hang', (hang.address() as { port: number }).port)
      const run = await runScript(dataDir, fixture)
      expect(run).toMatchObject({ code: 0, stdout: '', stderr: '' })
    } finally {
      hang.closeAllConnections()
      hang.close()
    }
  })
})
