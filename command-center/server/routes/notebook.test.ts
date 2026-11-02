import { mkdirSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Store } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let base = ''
let close: () => Promise<unknown>
beforeAll(async () => {
  root = tempFolder('cc-notebook-route-')
  const dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('default', dataDir, path.join(root, 'sandbox'))
  const env = { ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: tempFolder('cc-notebook-route-home-') }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const post = (route: string, body: unknown, origin = base) => fetch(`${base}/api/notebook/${route}`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })
const notebook = async () => ((await (await fetch(`${base}/api/state`)).json()) as { store: Store }).store.notebooks[0]!

async function until(done: () => Promise<boolean>) {
  for (let i = 0; i < 200 && !(await done()); i++) await new Promise((r) => setTimeout(r, 50))
  expect(await done()).toBe(true)
}

describe('notebook routes', () => {
  it('T10.02 a send answers 202, files the note under the client and shows the reply', async () => {
    const text = '#reply:{"reply":"Which client?","add":[{"client":"Globex","text":"Kickoff moved"}],"newClients":[]}'
    const res = await post('send', { text })
    expect(res.status).toBe(202)
    await until(async () => (await notebook()).chat?.messages.at(-1)?.from === 'assistant')

    const book = await notebook()
    const globex = book.clients.find((c) => c.name === 'Globex')!
    expect(book.entries.find((e) => e.text === 'Kickoff moved')).toMatchObject({ clientId: globex.id, raw: text })
    expect(book.chat!.messages.at(-1)).toMatchObject({ from: 'assistant', text: 'Which client?' })
  })

  it('T10.02 a new client is created before its note, and an unknown client is not filed', async () => {
    const before = (await notebook()).entries.length
    await post('send', { text: '#reply:{"reply":"Added.","add":[{"client":"Hooli","text":"Signed"},{"client":"Nobody Inc","text":"Visited"}],"newClients":["Hooli"]}' })
    await until(async () => (await notebook()).entries.length > before)

    const book = await notebook()
    const hooli = book.clients.find((c) => c.name === 'Hooli')!
    expect(book.entries.filter((e) => e.text === 'Signed')).toMatchObject([{ clientId: hooli.id }])
    expect(book.entries.some((e) => e.text === 'Visited')).toBe(false)
  })

  it('T10.02 undo-filed takes the note back out and the receipt says undone', async () => {
    const receipt = (await notebook()).chat!.messages.findLast((m) => m.filed?.length)!
    const id = receipt.filed![0]!
    expect((await post('undo-filed', { entryId: id })).status).toBe(200)

    const book = await notebook()
    expect(book.entries.some((e) => e.id === id)).toBe(false)
    expect(book.chat!.messages.find((m) => m.filed?.includes(id))!.undone).toContain(id)
  })

  it('T10.02 refuses bad input, an unknown note, and a request from another origin', async () => {
    expect((await post('send', { text: '  ' })).status).toBe(400)
    expect((await post('send', {})).status).toBe(400)
    expect((await post('undo-filed', {})).status).toBe(400)
    expect((await post('undo-filed', { entryId: 'nope' })).status).toBe(404)
    expect((await post('send', { text: 'hi' }, 'http://evil.example')).status).toBe(403)
  })
})
