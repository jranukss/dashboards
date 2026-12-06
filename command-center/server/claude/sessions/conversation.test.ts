import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { claudeSession, task as taskOf } from '../../../tests/store-builders.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import { adoptConversation, NO_CONVERSATION, TRANSCRIPT_GONE } from './conversation.ts'

let home = ''
const stores: Store[] = []
beforeEach(() => {
  home = mkdtempSync(path.join(os.tmpdir(), 'cc-adopt-home-'))
})
afterEach(async () => {
  await Promise.all(stores.splice(0).map((s) => s.close()))
  rmSync(home, { recursive: true, force: true })
})

const chat = { sessionId: 'fx-chat', startedAt: 1000, messages: [{ from: 'you', text: 'Hi', at: 1000 }, { from: 'claude', text: 'Hello', at: 2000 }] } as const

async function harness(tasks = [taskOf({ id: 'g', title: 'Help Steven', status: 'review', chat: { ...chat, messages: [...chat.messages] } }), taskOf({ id: 'n', title: 'No chat' })], sessions = [] as ReturnType<typeof claudeSession>[]) {
  const backend: StoreBackend = { load: async () => ({ ...emptyStore(), tasks, sessions }), save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  stores.push(store)
  return { store, options: { store, home, cwd: path.join(home, 'conversations'), now: () => 5000 } }
}

function writeTranscript(id: string) {
  const dir = path.join(home, 'projects', 'conversations')
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, `${id}.jsonl`), '{}\n')
}

describe('adoptConversation', () => {
  it('T18.02 general chat becomes a read-only session with the same id, once', async () => {
    const { store, options } = await harness()
    writeTranscript('fx-chat')
    const first = await adoptConversation(options, 'g')
    expect(first).toMatchObject({ ok: true, created: true })
    if (!first.ok) return
    expect(first.session).toMatchObject({
      owner: { kind: 'task', taskId: 'g' },
      claudeSessionId: 'fx-chat',
      title: 'Help Steven',
      view: 'chat',
      readOnly: true,
      state: 'idle',
      createdAt: 1000,
      lastActivityAt: 2000,
    })
    // The folder it runs in exists before its first message.
    expect(realpathSync.native(options.cwd)).toBe(first.session.cwd)
    const again = await adoptConversation(options, 'g')
    expect(again).toMatchObject({ ok: true, created: false })
    expect(again.ok && again.session.id).toBe(first.session.id)
    expect(store.get().sessions).toHaveLength(1)
    // The task keeps its saved conversation, is not linked to the session and does not move (Q-022).
    const task = store.get().tasks.find((t) => t.id === 'g')!
    expect(task.chat?.messages).toHaveLength(2)
    expect(task.session).toBeUndefined()
    expect(task.status).toBe('review')
  })

  it('T18.02 two asks at once make one session', async () => {
    const { store, options } = await harness()
    writeTranscript('fx-chat')
    await Promise.all([adoptConversation(options, 'g'), adoptConversation(options, 'g')])
    expect(store.get().sessions).toHaveLength(1)
  })

  it('T18.02 a task with no saved conversation, a missing transcript or no record makes no session (negative)', async () => {
    const { store, options } = await harness()
    expect(await adoptConversation(options, 'n')).toEqual({ ok: false, status: 409, error: NO_CONVERSATION })
    expect(await adoptConversation(options, 'g')).toEqual({ ok: false, status: 409, error: TRANSCRIPT_GONE, reason: 'transcript-gone' })
    expect(await adoptConversation(options, 'ghost')).toMatchObject({ ok: false, status: 404 })
    expect(store.get().sessions).toHaveLength(0)
  })

  it('T18.02 a task that already has a session gets that one, not a second (a session started fresh after the transcript went)', async () => {
    const own = claudeSession({ id: 's1', claudeSessionId: 'new-id', owner: { kind: 'task', taskId: 'g' }, readOnly: true })
    const { store, options } = await harness(undefined, [own])
    writeTranscript('fx-chat')
    const result = await adoptConversation(options, 'g')
    expect(result.ok && result.session.id).toBe('s1')
    expect(store.get().sessions).toHaveLength(1)
  })
})
