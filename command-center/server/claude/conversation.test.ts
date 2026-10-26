import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LiveMessage, Replied } from '../../shared/live.ts'
import type { Task } from '../../shared/model.ts'
import { appendLines, transcriptWriter } from '../../tests/fixtures/claude-lines.mjs'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { project, task } from '../../tests/store-builders.ts'
import { fileBackend } from '../store/backend.ts'
import { openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import { createConversations, NOT_GENERAL, TRANSCRIPT_GONE } from './conversation.ts'
import type { Conversations } from './conversation.ts'
import { findTranscript } from './transcript.ts'

let root = ''
let home = ''
let cwd = ''
let calls = ''
let store: Store
let talk: Conversations
let live: LiveMessage[]
let replied: Replied[]
/** The environment `claude` runs with; a test changes it between calls. */
let env: NodeJS.ProcessEnv

/** Records the arguments and folder of every call, then runs the stub `claude`; with CC_TEST_FAIL set it fails instead. */
function recorder(): string {
  const file = path.join(root, 'claude-recorder.mjs')
  writeFileSync(
    file,
    `import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd() }) + '\\n')
if (process.env.CC_TEST_FAIL) {
  console.log(JSON.stringify({ type: 'result', is_error: true, result: 'The test asked Claude to fail.' }))
  process.exit(1)
}
await import(pathToFileURL(${JSON.stringify(STUB_CLAUDE)}).href)
`,
  )
  return file
}

const recorded = (): { args: string[]; cwd: string }[] =>
  readFileSync(calls, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))

const get = (id: string): Task => store.get().tasks.find((t) => t.id === id)!

async function until(done: () => boolean) {
  for (let i = 0; i < 800 && !done(); i++) await new Promise((r) => setTimeout(r, 25))
  expect(done()).toBe(true)
}

/** Sends and waits until the call has finished, whether it replied or failed. */
async function sendAndWait(id: string, text: string) {
  const before = recorded().length
  const sent = await talk.send(id, text)
  await until(() => recorded().length > before && !talk.live.get(id))
  return sent
}

/** A message whose call failed, but whose words had already reached the session's transcript. */
async function failedAfterReaching(id: string, text: string) {
  env.CC_TEST_FAIL = '1'
  await sendAndWait(id, text)
  env.CC_TEST_FAIL = ''
  const sessionId = get(id).chat!.sessionId
  const dir = path.join(home, 'projects', 'fixture')
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${sessionId}.jsonl`)
  appendLines(file, [transcriptWriter({ sessionId, cwd, now: () => new Date(Date.now() + 1) }).user(text)])
  return file
}

beforeEach(async () => {
  root = tempFolder('cc-conversation-')
  home = path.join(root, 'claude')
  cwd = path.join(root, 'data', 'conversations')
  calls = path.join(root, 'calls.jsonl')
  writeFileSync(calls, '')
  mkdirSync(home, { recursive: true })
  env = { ...process.env, CC_CLAUDE_HOME: home, CC_TEST_FAIL: '' }
  store = await openStore(fileBackend(path.join(root, 'data'), { log: () => undefined }))
  store.apply((d) => {
    d.projects.push(project('p-play'))
    d.tasks.push(task({ id: 't-general', status: 'pending' }), task({ id: 't-other', status: 'progress' }), task({ id: 't-project', projectId: 'p-play' }))
  })
  live = []
  replied = []
  const bin = recorder()
  talk = createConversations({ store, home, cwd, claude: () => ({ bin, dataDir: path.join(root, 'data'), env }), publishLive: (m) => live.push(m), publishReplied: (m) => replied.push(m), timeoutMs: 20_000 })
})

afterEach(async () => {
  await store.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

describe('conversation: sending', { timeout: 30_000 }, () => {
  it('T08.01 AC 1: the first message starts a new session in data/conversations with read-only tools only', async () => {
    expect(await talk.send('t-general', 'What is the Agent SDK?')).toEqual({ ok: true })
    // The message is saved at once, before Claude answers.
    expect(get('t-general').chat).toMatchObject({ messages: [{ from: 'you', text: 'What is the Agent SDK?' }] })
    expect(talk.live.get('t-general')).toMatchObject({ state: 'working', replying: true })
    await until(() => replied.length === 1)

    const [call] = recorded()
    const sessionId = get('t-general').chat!.sessionId
    expect(sessionId).toMatch(/^[0-9a-f-]{36}$/)
    expect(call!.args[call!.args.indexOf('--session-id') + 1]).toBe(sessionId)
    expect(call!.args).not.toContain('--resume')
    expect(call!.args.slice(call!.args.indexOf('--allowedTools'))).toEqual(['--allowedTools', 'Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', '--session-id', sessionId])
    for (const edit of ['Edit', 'MultiEdit', 'Write', 'Bash', 'PowerShell', 'NotebookEdit']) expect(call!.args).not.toContain(edit)
    expect(path.resolve(call!.cwd).toLowerCase()).toBe(path.resolve(cwd).toLowerCase())

    expect(get('t-general').chat!.messages.map((m) => m.from)).toEqual(['you', 'claude'])
    expect(get('t-general').chat!.messages[1]!.text).toMatch(/^Done\./)
    expect(talk.live.get('t-general')).toBeUndefined()
    expect(live.map((m) => m.state)).toEqual(['working', 'none'])
    expect(replied).toEqual([{ taskId: 't-general', at: expect.any(Number) }])
  })

  it('T08.01 AC 2: the next message resumes the same session', async () => {
    await sendAndWait('t-general', 'First')
    await until(() => replied.length === 1)
    await sendAndWait('t-general', 'Second')
    await until(() => replied.length === 2)

    const [first, second] = recorded()
    const sessionId = get('t-general').chat!.sessionId
    expect(first!.args).toContain('--session-id')
    expect(second!.args[second!.args.indexOf('--resume') + 1]).toBe(sessionId)
    expect(second!.args).not.toContain('--session-id')
    expect(get('t-general').chat!.messages.map((m) => `${m.from}:${m.text.slice(0, 6)}`)).toEqual(['you:First', 'claude:Done. ', 'you:Second', 'claude:Done. '])
  })

  it('T08.01 AC 3: a failed call marks the message failed with its text, and the task keeps its status', async () => {
    env.CC_TEST_FAIL = '1'
    const before = get('t-general')
    await sendAndWait('t-general', 'Will not arrive')

    expect(get('t-general').chat!.messages).toEqual([{ from: 'you', text: 'Will not arrive', at: expect.any(Number), failed: true }])
    expect(get('t-general').status).toBe(before.status)
    expect(get('t-general').order).toBe(before.order)
    expect(get('t-general').history).toEqual(before.history)
    expect(replied).toEqual([])
    expect(talk.live.get('t-general')).toBeUndefined()
  })

  it('T08.01 trying again with the same words takes the failed message back, without repeating it', async () => {
    env.CC_TEST_FAIL = '1'
    await sendAndWait('t-general', 'Once more')
    env.CC_TEST_FAIL = ''
    await sendAndWait('t-general', 'Once more')
    await until(() => replied.length === 1)

    expect(get('t-general').chat!.messages.map((m) => [m.from, m.failed])).toEqual([['you', undefined], ['claude', undefined]])
    // Nothing was created by the first call, so the second starts the session again.
    expect(recorded().map((c) => c.args.includes('--session-id'))).toEqual([true, true])
  })

  it('T08.01 a first message that failed after the session was created is resumed, not created again', async () => {
    await sendAndWait('t-general', 'Break #scenario:error')
    expect(get('t-general').chat!.messages[0]).toMatchObject({ failed: true })
    await sendAndWait('t-general', 'Now it works')
    expect(recorded()[1]!.args).toContain('--resume')
  })

  it('T08.01 a second send while Claude is replying is refused', async () => {
    expect(await talk.send('t-general', 'One')).toEqual({ ok: true })
    expect(await talk.send('t-general', 'Two')).toMatchObject({ ok: false, reason: 'replying' })
    await until(() => replied.length === 1)
    expect(get('t-general').chat!.messages.filter((m) => m.from === 'you')).toHaveLength(1)
    // Another task is not held up by it.
    expect(await talk.send('t-other', 'Meanwhile')).toEqual({ ok: true })
    await until(() => replied.length === 2)
  })

  it('T08.01 refuses empty or over-long text and an unknown task, and saves nothing', async () => {
    expect(await talk.send('t-general', '  ')).toMatchObject({ ok: false, reason: 'bad-text' })
    expect(await talk.send('t-general', 'x'.repeat(20_001))).toMatchObject({ ok: false, reason: 'bad-text' })
    expect(await talk.send('t-ghost', 'hi')).toMatchObject({ ok: false, reason: 'unknown-task' })
    expect(get('t-general').chat).toBeUndefined()
    expect(recorded()).toEqual([])
  })

  it('T08.01 an answer with only spaces counts as a failure', async () => {
    env.CC_TEST_FAIL = ''
    const blank = path.join(root, 'blank.mjs')
    writeFileSync(blank, "console.log(JSON.stringify({ type: 'result', is_error: false, result: '   ' }))\n")
    const quiet = createConversations({ store, home, cwd, claude: () => ({ bin: blank, dataDir: path.join(root, 'data'), env }), publishLive: () => undefined, publishReplied: (m) => replied.push(m) })
    await quiet.send('t-general', 'Anyone there?')
    await until(() => get('t-general').chat!.messages[0]!.failed === true)
    expect(replied).toEqual([])
  })
})

describe('conversation: hardening', { timeout: 30_000 }, () => {
  it('T08.03 AC 1: a project task cannot start a conversation', async () => {
    expect(await talk.send('t-project', 'Hello')).toEqual({ ok: false, reason: 'not-general', message: NOT_GENERAL })
    expect(get('t-project').chat).toBeUndefined()
    expect(recorded()).toHaveLength(0)
  })

  it('T08.03 AC 2: a moved task keeps its conversation and can send', async () => {
    await sendAndWait('t-general', 'Before the move')
    await until(() => replied.length === 1)
    store.apply((d) => {
      d.tasks.find((t) => t.id === 't-general')!.projectId = 'p-play'
    })
    expect(await sendAndWait('t-general', 'After the move')).toEqual({ ok: true })
    await until(() => replied.length === 2)
    expect(get('t-general').chat!.messages.map((m) => m.from)).toEqual(['you', 'claude', 'you', 'claude'])
    expect(recorded()[1]!.args).toContain('--resume')
  })

  it('T08.03 AC 3: a reply settling after the store failed is logged, not an unhandled rejection', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    try {
      await talk.send('t-general', 'Hello')
      vi.spyOn(store, 'apply').mockImplementation(() => {
        throw new Error('the store is closed')
      })
      await until(() => recorded().length > 0 && !talk.live.get('t-general'))
      const log = path.join(root, 'data', 'logs', 'server.log')
      const logged = () => (existsSync(log) ? readFileSync(log, 'utf8') : '')
      await until(() => logged().includes('\n'))
      expect(logged()).toMatch(/\[conversation\] conversation reply not saved: t-general: the store is closed/)
      await new Promise((r) => setTimeout(r, 50))
      expect(unhandled).not.toHaveBeenCalled()
      expect(replied).toEqual([])
      // The task is free again.
      vi.restoreAllMocks()
      expect(await talk.send('t-general', 'Again')).toEqual({ ok: true })
      await until(() => replied.length === 1)
    } finally {
      process.off('unhandledRejection', unhandled)
      vi.restoreAllMocks()
    }
  })

  it('T08.03 AC 4: a same-text retry after a failed message that reached the transcript shows once', async () => {
    await failedAfterReaching('t-general', 'Please look')
    await sendAndWait('t-general', 'Please look')
    await until(() => replied.length === 1)

    const rebuilt = await talk.rebuild('t-general')
    expect(rebuilt!.messages.map((m) => `${m.from}:${m.text}`)).toEqual(['you:Please look', expect.stringMatching(/^claude:Done\./)])
    expect(rebuilt!.messages[0]!.failed).toBeUndefined()
  })

  it('T08.03 AC 5: two real identical messages both show', async () => {
    await sendAndWait('t-general', 'yes')
    await until(() => replied.length === 1)
    await sendAndWait('t-general', 'yes')
    await until(() => replied.length === 2)

    const rebuilt = await talk.rebuild('t-general')
    expect(rebuilt!.messages.map((m) => m.from)).toEqual(['you', 'claude', 'you', 'claude'])
  })

  it('T08.03 AC 6: a failed message held by the transcript shows once, unfailed, after a terminal turn', async () => {
    const file = await failedAfterReaching('t-general', 'Break it')
    expect((await talk.rebuild('t-general'))!.messages).toMatchObject([{ text: 'Break it', failed: true }])
    const chat = get('t-general').chat!
    const w = transcriptWriter({ sessionId: chat.sessionId, cwd, entrypoint: 'cli', now: () => new Date(Date.now() + 60_000) })
    appendLines(file, [w.user('And from the terminal'), w.text('The terminal answer.')])

    const rebuilt = await talk.rebuild('t-general')
    expect(rebuilt!.messages.map((m) => `${m.from}:${m.text}`)).toEqual(['you:Break it', 'you:And from the terminal', 'claude:The terminal answer.'])
    expect(rebuilt!.messages[0]!.failed).toBeUndefined()
  })
})

describe('conversation: rebuilding', { timeout: 30_000 }, () => {
  it('T08.01 AC 4: turns taken in a terminal show up too, once', async () => {
    await sendAndWait('t-general', 'From the dashboard')
    await until(() => replied.length === 1)
    const chat = get('t-general').chat!
    const file = (await findTranscript(chat.sessionId, home))!
    const w = transcriptWriter({ sessionId: chat.sessionId, cwd, entrypoint: 'cli', now: () => new Date(Date.now() + 60_000) })
    const read = w.toolUse('Read', { file_path: path.join(cwd, 'notes.md') })
    appendLines(file, [w.user('And from the terminal'), read, w.toolResult(read, 'ok'), w.text('Checking the notes first.'), w.text('The terminal answer.')])

    const rebuilt = await talk.rebuild('t-general')
    expect(rebuilt!.transcriptMissing).toBe(false)
    expect(rebuilt!.messages.map((m) => `${m.from}:${m.text}`)).toEqual([
      'you:From the dashboard',
      expect.stringMatching(/^claude:Done\./),
      'you:And from the terminal',
      'claude:The terminal answer.',
    ])
    // Reading does not change the task.
    expect(get('t-general').chat!.messages).toHaveLength(2)
  })

  it('T08.01 a failed message that did reach the transcript is shown once, still failed', async () => {
    await sendAndWait('t-general', 'Break #scenario:error')
    const rebuilt = await talk.rebuild('t-general')
    expect(rebuilt!.messages).toHaveLength(1)
    expect(rebuilt!.messages[0]).toMatchObject({ failed: true })
  })

  it('T08.01 AC 5: without the transcript the saved messages come back flagged', async () => {
    await sendAndWait('t-general', 'Hello')
    await until(() => replied.length === 1)
    const chat = get('t-general').chat!
    rmSync((await findTranscript(chat.sessionId, home))!)

    expect(await talk.rebuild('t-general')).toEqual({ messages: chat.messages, transcriptMissing: true })
    expect(await talk.send('t-general', 'Still there?')).toEqual({ ok: false, reason: 'transcript-missing', message: TRANSCRIPT_GONE })
    expect(get('t-general').chat!.messages).toHaveLength(2)
    expect(recorded()).toHaveLength(1)
  })

  it('T08.01 a conversation whose first call never left a transcript is not reported as gone', async () => {
    env.CC_TEST_FAIL = '1'
    await sendAndWait('t-general', 'Hello')
    expect(await talk.rebuild('t-general')).toMatchObject({ transcriptMissing: false, messages: [{ text: 'Hello', failed: true }] })
  })

  it('T08.01 a task with no conversation has no messages, and an unknown task is not found', async () => {
    expect(await talk.rebuild('t-general')).toEqual({ messages: [], transcriptMissing: false })
    expect(await talk.rebuild('t-ghost')).toBeUndefined()
  })
})
