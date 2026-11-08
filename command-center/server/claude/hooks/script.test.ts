import { spawn } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { freePort } from '../../../tests/port.ts'
import { removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { configFile, scriptFile, writeSupport } from './install.ts'
import { HOOK_FIELDS } from './script.ts'

const root = tempFolder('cc-hook-script-')
afterAll(() => removeSandbox(root))

const fixture = readFileSync(path.join(import.meta.dirname, '../../../tests/fixtures/hooks/stop-with-text.json'), 'utf8')

/** Runs the written script as Claude does (`node <script> --command-center-hook`, the payload on stdin). */
function runScript(dataDir: string, stdin: string): Promise<{ code: number | null; stdout: string; stderr: string; ms: number }> {
  return new Promise((resolve, reject) => {
    const started = performance.now()
    const child = spawn(process.execPath, [scriptFile(dataDir), '--command-center-hook'], { stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => (stdout += d))
    child.stderr.on('data', (d) => (stderr += d))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, stdout, stderr, ms: performance.now() - started }))
    child.stdin.end(stdin)
  })
}

async function dataFolder(name: string, port: number): Promise<string> {
  const dataDir = path.join(root, name)
  await writeSupport(dataDir, port)
  return dataDir
}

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
  it('T12.04 script exits 0 within 1 s with no server, no stdout', async () => {
    const dataDir = await dataFolder('no-server', await freePort())
    const run = await runScript(dataDir, fixture)
    expect(run).toMatchObject({ code: 0, stdout: '', stderr: '' })
    expect(run.ms).toBeLessThan(1000)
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

  it('T12.04 script gives up after 700 ms on a server that never answers', async () => {
    const hang = createServer(() => undefined)
    await new Promise<void>((resolve) => hang.listen(0, '127.0.0.1', resolve))
    try {
      const dataDir = await dataFolder('hang', (hang.address() as { port: number }).port)
      const run = await runScript(dataDir, fixture)
      expect(run).toMatchObject({ code: 0, stdout: '', stderr: '' })
      expect(run.ms).toBeLessThan(1500)
    } finally {
      hang.closeAllConnections()
      hang.close()
    }
  })
})
