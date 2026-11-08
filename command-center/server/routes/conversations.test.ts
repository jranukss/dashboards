import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let openerLog = ''
let base = ''
let close: () => Promise<unknown>
beforeAll(async () => {
  root = tempFolder('cc-conversation-route-')
  const dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('default', dataDir, path.join(root, 'sandbox'))
  openerLog = path.join(root, 'opener.log')
  const env = { ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: tempFolder('cc-conversation-route-home-'), CC_OPENER_LOG: openerLog }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const post = (id: string, body: unknown, origin = base) => fetch(`${base}/api/conversations/${id}/send`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })
const open = (id: string, body: unknown, origin = base) => fetch(`${base}/api/conversations/${id}/open`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })
const logged = () => readFileSync(openerLog, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const get = (id: string) => fetch(`${base}/api/conversations/${id}`)

/** Reads the event stream until `name` arrives, and returns its data. */
async function eventNamed(name: string, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(`${base}/api/events`, { signal })
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let text = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) throw new Error(`The stream ended before ${name}`)
    text += decoder.decode(value, { stream: true })
    const found = new RegExp(`event: ${name}\\ndata: (.*)\\n`).exec(text)
    if (found) return JSON.parse(found[1]!)
  }
}

describe('conversation routes', () => {
  it('T08.01 a send answers 202, the reply comes as replied, and the conversation lists both messages', async () => {
    const controller = new AbortController()
    const listening = eventNamed('replied', controller.signal)
    // The stream must be open before the reply, so give the request a moment to connect.
    await new Promise((r) => setTimeout(r, 200))

    const sent = await post('t-kevin', { text: 'hello' })
    expect(sent.status).toBe(202)
    expect(await listening).toEqual({ taskId: 't-kevin', at: expect.any(Number) })
    controller.abort()

    const conversation = await (await get('t-kevin')).json()
    expect(conversation.transcriptMissing).toBe(false)
    expect(conversation.messages.map((m: { from: string }) => m.from)).toEqual(['you', 'claude'])
    expect(conversation.messages[0].text).toBe('hello')
  })

  it('T08.01 a conversation whose transcript is gone returns its saved messages flagged', async () => {
    const res = await get('t-steven')
    expect(res.status).toBe(200)
    const conversation = await res.json()
    expect(conversation.transcriptMissing).toBe(true)
    expect(conversation.messages).toHaveLength(2)
    const again = await post('t-steven', { text: 'still there?' })
    expect(again.status).toBe(409)
    expect((await again.json()).error).toMatch(/transcript is gone/)
  })

  it('T08.03 send on a project task without a conversation is 400 and calls no CLI', async () => {
    const res = await post('t-onboarding', { text: 'hi' })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Only general tasks can start a conversation with Claude here.')
    expect(await (await get('t-onboarding')).json()).toEqual({ messages: [], transcriptMissing: false })
  })

  it('T08.01 refuses bad input, an unknown task and foreign origins', async () => {
    expect((await post('t-kevin', {})).status).toBe(400)
    expect((await post('t-kevin', { text: 3 })).status).toBe(400)
    expect((await post('t-ghost', { text: 'hi' })).status).toBe(404)
    expect((await get('t-ghost')).status).toBe(404)
    expect((await post('t-kevin', { text: 'hi' }, 'https://example.com')).status).toBe(403)
  })

  it('T08.02 Continue in terminal runs claude --resume in the conversations folder; Open a copy opens the resume link', async () => {
    const sessionId = (await (await fetch(`${base}/api/state`)).json()).store.tasks.find((t: { id: string }) => t.id === 't-kevin').chat.sessionId
    expect((await open('t-kevin', { as: 'terminal' })).status).toBe(200)
    expect((await open('t-kevin', { as: 'app' })).status).toBe(200)
    const [terminal, app] = logged()
    expect(terminal).toMatchObject({ target: 'terminal', argv: [process.execPath, STUB_CLAUDE, '--resume', sessionId] })
    expect(path.basename(terminal.folder)).toBe('conversations')
    expect(app).toMatchObject({ target: `claude://resume?session=${sessionId}` })
  })

  it('T08.02 opening refuses a gone transcript, no conversation, an unknown task, bad input and foreign origins', async () => {
    const gone = await open('t-steven', { as: 'terminal' })
    expect(gone.status).toBe(409)
    expect((await gone.json()).error).toMatch(/transcript is gone/)
    expect((await open('t-onboarding', { as: 'terminal' })).status).toBe(409)
    expect((await open('t-ghost', { as: 'terminal' })).status).toBe(404)
    expect((await open('t-kevin', { as: 'sh' })).status).toBe(400)
    expect((await open('t-kevin', {})).status).toBe(400)
    expect((await open('t-kevin', { as: 'terminal' }, 'https://example.com')).status).toBe(403)
    expect(logged()).toHaveLength(2)
  })
})
