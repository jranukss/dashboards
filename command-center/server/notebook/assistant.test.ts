import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Notebook } from '../../shared/model.ts'
import { DEFAULT_SYNC_INSTRUCTIONS } from '../../shared/notebook.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { findTranscript } from '../claude/transcript.ts'
import { fileBackend } from '../store/backend.ts'
import { runCommand } from '../store/commands/index.ts'
import { openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import { createAssistant, UNREADABLE } from './assistant.ts'
import type { Assistant } from './assistant.ts'

let root = ''
let home = ''
let cwd = ''
let calls = ''
let store: Store
let assistant: Assistant
let bin = STUB_CLAUDE
/** What the clock says: Saturday Oct 17 2026, in the week Wed Oct 14 to Tue Oct 20. */
let clock = new Date(2026, 9, 17, 10, 0).getTime()

const book = (): Notebook => store.get().notebooks.find((n) => n.id === 'weekly-sync')!
const clientId = (name: string) => book().clients.find((c) => c.name === name)!.id

/** The text Juan sends, with the answer the stub `claude` will give as the structured output. */
const say = (words: string, answer: object) => `${words} #reply:${JSON.stringify(answer)}`

const recorded = (): { args: string[]; cwd: string; systemPrompt?: string; systemPromptFile?: string }[] =>
  readFileSync(calls, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))

const argAfter = (args: string[], flag: string) => args[args.indexOf(flag) + 1]

/** True once the last message is an answer, or Juan's own message marked failed. */
const settled = () => {
  const last = book().chat?.messages.at(-1)
  return !!last && (last.from === 'assistant' || last.failed === true)
}

async function until(done: () => boolean) {
  for (let i = 0; i < 800 && !done(); i++) await new Promise((r) => setTimeout(r, 25))
  expect(done()).toBe(true)
}

/** Sends and waits until the call has finished. */
async function sendAndWait(text: string) {
  expect(await assistant.send(text)).toEqual({ ok: true })
  await until(settled)
}

beforeEach(async () => {
  root = tempFolder('cc-assistant-')
  home = path.join(root, 'claude')
  cwd = path.join(root, 'data', 'notebooks', 'weekly-sync')
  calls = path.join(root, 'calls.jsonl')
  mkdirSync(home, { recursive: true })
  bin = STUB_CLAUDE
  clock = new Date(2026, 9, 17, 10, 0).getTime()
  store = await openStore(fileBackend(path.join(root, 'data'), { log: () => undefined }))
  store.apply((d) => {
    d.settings.assistantModel = 'sonnet'
    d.notebooks.push({
      id: 'weekly-sync',
      name: 'Weekly sync notes',
      dueWeekday: 2,
      instructions: '',
      clients: [
        { id: 'c-acme', name: 'Acme Corp' },
        { id: 'c-globex', name: 'Globex' },
        { id: 'c-old', name: 'Old Co', removedAt: 1 },
      ],
      entries: [],
    })
  })
  const env = { ...process.env, CC_CLAUDE_HOME: home, CC_CLAUDE_ARGS_LOG: calls }
  assistant = createAssistant({ store, home, cwd, claude: () => ({ bin, dataDir: path.join(root, 'data'), env }), now: () => clock, timeoutMs: 20_000 })
})

afterEach(async () => {
  await store.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

describe('assistant: filing', { timeout: 30_000 }, () => {
  it('T10.02 AC 1: files the Globex note with Juan\'s words as raw and shows the question; nothing is filed for the other fact', async () => {
    const words = 'globex moved kickoff to nov, also something happened with sso'
    await sendAndWait(say(words, { reply: 'Which client is the SSO item for?', add: [{ client: 'Globex', text: 'Kickoff moved to November.' }], newClients: [] }))

    expect(book().entries).toHaveLength(1)
    expect(book().entries[0]).toMatchObject({ clientId: 'c-globex', text: 'Kickoff moved to November.', raw: expect.stringContaining(words), cycle: '2026-10-20', at: clock })
    const [mine, reply] = book().chat!.messages
    expect(mine).toMatchObject({ from: 'you', at: clock })
    expect(reply).toMatchObject({ from: 'assistant', text: 'Which client is the SSO item for?', filed: [book().entries[0]!.id] })
  })

  it('T10.02 the message is saved at once, before Claude answers', async () => {
    expect(await assistant.send(say('acme signed', { reply: 'Filed.', add: [], newClients: [] }))).toEqual({ ok: true })
    expect(book().chat!.messages.map((m) => m.from)).toEqual(['you'])
    await until(settled)
  })

  it('T10.02 AC 2: creates a new client before filing its note, once, and matches names without regard to case', async () => {
    await sendAndWait(say('yes add hooli, and acme paid', { reply: 'Done.', add: [{ client: 'hooli', text: 'Contract signed.' }, { client: 'ACME corp', text: 'Paid the invoice.' }], newClients: ['Hooli', 'acme corp'] }))

    expect(book().clients.filter((c) => c.name.toLowerCase() === 'hooli')).toHaveLength(1)
    expect(book().clients.filter((c) => c.name.toLowerCase() === 'acme corp')).toHaveLength(1)
    expect(book().entries.map((e) => [e.clientId, e.text])).toEqual([
      [clientId('Hooli'), 'Contract signed.'],
      ['c-acme', 'Paid the invoice.'],
    ])
  })

  it('T10.02 AC 3: an unknown client, or a removed one, is never filed, and the reply is still shown', async () => {
    await sendAndWait(say('nobody inc was here', { reply: "I don't know Nobody Inc. Add it as a client?", add: [{ client: 'Nobody Inc', text: 'Visited.' }, { client: 'Old Co', text: 'Called.' }], newClients: [] }))

    expect(book().entries).toEqual([])
    expect(book().clients.map((c) => c.name)).not.toContain('Nobody Inc')
    expect(book().chat!.messages.at(-1)).toMatchObject({ from: 'assistant', text: "I don't know Nobody Inc. Add it as a client?" })
    expect(book().chat!.messages.at(-1)!.filed).toBeUndefined()
  })

  it('T10.02 an answer that does not fit the schema files nothing and says it could not be read', async () => {
    await sendAndWait(say('acme news', { reply: 'Filed.', add: [{ client: 'Acme Corp' }] }))

    expect(book().entries).toEqual([])
    expect(book().chat!.messages.at(-1)).toMatchObject({ from: 'assistant', text: UNREADABLE })
    expect(book().chat!.messages[0]!.failed).toBeUndefined()
  })

  it('T10.02 an answer with extra fields is not read either', async () => {
    await sendAndWait(say('acme news', { reply: 'Filed.', add: [], newClients: [], delete: ['c-acme'] }))
    expect(book().chat!.messages.at(-1)).toMatchObject({ text: UNREADABLE })
  })
})

describe('assistant: the week\'s session', { timeout: 30_000 }, () => {
  it('T10.02 AC 4: the first message of the week gets --session-id, the next --resume with that id, and a new week starts a new session', async () => {
    const ok = { reply: 'Ok.', add: [], newClients: [] }
    await sendAndWait(say('one', ok))
    const sessionId = book().chat!.sessionId
    expect(book().chat!.cycle).toBe('2026-10-20')
    await sendAndWait(say('two', ok))
    expect(book().chat!.sessionId).toBe(sessionId)

    const [first, second] = recorded()
    expect(argAfter(first!.args, '--session-id')).toBe(sessionId)
    expect(first!.args).not.toContain('--resume')
    expect(argAfter(second!.args, '--resume')).toBe(sessionId)
    expect(second!.args).not.toContain('--session-id')
    expect(book().chat!.messages.map((m) => m.from)).toEqual(['you', 'assistant', 'you', 'assistant'])

    clock = new Date(2026, 9, 21, 0, 0).getTime()
    await sendAndWait(say('three', ok))
    const third = recorded()[2]!
    expect(book().chat).toMatchObject({ cycle: '2026-10-27' })
    expect(book().chat!.messages).toHaveLength(2)
    expect(book().chat!.sessionId).not.toBe(sessionId)
    expect(argAfter(third.args, '--session-id')).toBe(book().chat!.sessionId)
    expect(third.args).not.toContain('--resume')
  })

  it('T10.02 a note written just before the week ended belongs to that week', async () => {
    clock = new Date(2026, 9, 20, 23, 59).getTime()
    await sendAndWait(say('acme late news', { reply: 'Filed.', add: [{ client: 'Acme Corp', text: 'Late news.' }], newClients: [] }))
    expect(book().entries[0]!.cycle).toBe('2026-10-20')
  })

  it('T10.02 the prompt carries today\'s date, the client list and the text', async () => {
    await sendAndWait(say('acme signed', { reply: 'Ok.', add: [], newClients: [] }))
    const transcript = readFileSync((await findTranscript(book().chat!.sessionId, home))!, 'utf8')
    expect(transcript).toContain('Today is Saturday 2026-10-17.')
    expect(transcript).toContain('Clients: [\\"Acme Corp\\",\\"Globex\\"]')
    expect(transcript).toContain('acme signed')
  })
})

describe('assistant: failures', { timeout: 30_000 }, () => {
  it('T10.02 AC 5: when the call fails nothing is filed and Juan\'s text is kept, marked failed', async () => {
    const words = 'acme news #scenario:error'
    await sendAndWait(say(words, { reply: 'Filed.', add: [{ client: 'Acme Corp', text: 'News.' }], newClients: ['Hooli'] }))

    expect(book().entries).toEqual([])
    expect(book().clients.map((c) => c.name)).not.toContain('Hooli')
    expect(book().chat!.messages).toHaveLength(1)
    expect(book().chat!.messages[0]).toMatchObject({ from: 'you', failed: true })
    expect(book().chat!.messages[0]!.text).toContain(words)
  })

  it('T10.02 trying again with the same words takes the failed message back instead of repeating it, and starts the session again', async () => {
    bin = path.join(root, 'no-such-claude.mjs')
    const text = say('acme signed', { reply: 'Filed.', add: [{ client: 'Acme Corp', text: 'Signed.' }], newClients: [] })
    await sendAndWait(text)
    expect(book().chat!.messages[0]!.failed).toBe(true)

    bin = STUB_CLAUDE
    await sendAndWait(text)
    expect(book().chat!.messages.map((m) => [m.from, m.failed])).toEqual([['you', undefined], ['assistant', undefined]])
    expect(book().entries).toHaveLength(1)
    expect(recorded().map((c) => c.args.includes('--session-id'))).toEqual([true])
  })

  it('T10.02 a second message while the Assistant is writing is refused', async () => {
    expect(await assistant.send(say('one', { reply: 'Ok.', add: [], newClients: [] }))).toEqual({ ok: true })
    expect(await assistant.send(say('two', { reply: 'Ok.', add: [], newClients: [] }))).toMatchObject({ ok: false, reason: 'replying' })
    await until(settled)
    expect(book().chat!.messages.filter((m) => m.from === 'you')).toHaveLength(1)
  })

  it.each(['', '   ', 'x'.repeat(20_001)])('T10.02 refuses a message that is empty or too long (%#)', async (text) => {
    expect(await assistant.send(text)).toMatchObject({ ok: false, reason: 'bad-text' })
    expect(book().chat).toBeUndefined()
  })
})

describe('assistant: how claude is called', { timeout: 30_000 }, () => {
  it('T10.02 AC 6: lean flags, the Settings model, the schema and the default instructions, in the weekly-sync folder', async () => {
    await sendAndWait(say('acme signed', { reply: 'Ok.', add: [], newClients: [] }))

    const [call] = recorded()
    expect(call!.args).toEqual(expect.arrayContaining(['--strict-mcp-config', '--disable-slash-commands', '--tools', '']))
    expect(argAfter(call!.args, '--model')).toBe('sonnet')
    expect(call!.args).not.toContain('--system-prompt')
    expect(call!.systemPrompt).toContain(DEFAULT_SYNC_INSTRUCTIONS.trim())
    expect(JSON.parse(argAfter(call!.args, '--json-schema')!)).toMatchObject({ required: ['reply', 'add', 'newClients'] })
    expect(path.resolve(call!.cwd).toLowerCase()).toBe(path.resolve(cwd).toLowerCase())
  })

  it('T10.04 AC 4: instructions saved with the command are the system prompt of the next message, and a reset brings the default back', async () => {
    const saved = runCommand(store, { type: 'notebook.instructions', payload: { text: 'Answer in Spanish.' }, expect: { instructions: '' } })
    expect(saved.status).toBe(200)
    await sendAndWait(say('one', { reply: 'Ok.', add: [], newClients: [] }))
    const reset = runCommand(store, { type: 'notebook.instructions', payload: { reset: true }, expect: { instructions: 'Answer in Spanish.' } })
    expect(reset.status).toBe(200)
    await sendAndWait(say('two', { reply: 'Ok.', add: [], newClients: [] }))

    const [first, second] = recorded()
    expect(first!.systemPrompt).toContain('Answer in Spanish.')
    expect(first!.systemPrompt).not.toContain('Weekly sync notes assistant')
    expect(second!.systemPrompt).toContain(DEFAULT_SYNC_INSTRUCTIONS.trim())
  })

  it('T10.02 the model is read at each call, and Juan\'s own instructions replace the default', async () => {
    store.apply((d) => {
      d.notebooks[0]!.instructions = 'Always be brief.'
    })
    await sendAndWait(say('one', { reply: 'Ok.', add: [], newClients: [] }))
    store.apply((d) => {
      d.settings.assistantModel = 'haiku'
    })
    await sendAndWait(say('two', { reply: 'Ok.', add: [], newClients: [] }))

    const [first, second] = recorded()
    expect(argAfter(first!.args, '--model')).toBe('sonnet')
    expect(argAfter(second!.args, '--model')).toBe('haiku')
    expect(first!.systemPrompt).toContain('Always be brief.')
    expect(first!.systemPrompt).not.toContain('Weekly sync notes assistant')
  })

  it('T10.02 works on a store that has no notebook yet', async () => {
    store.apply((d) => {
      d.notebooks = []
    })
    await sendAndWait(say('hello', { reply: 'Which client?', add: [], newClients: [] }))
    expect(book().chat!.messages.at(-1)).toMatchObject({ text: 'Which client?' })
  })
})

describe('assistant: the system prompt travels by file', { timeout: 30_000 }, () => {
  const ok = { reply: 'Ok.', add: [], newClients: [] }
  const promptFiles = () => (existsSync(path.join(root, 'data', 'tmp')) ? readdirSync(path.join(root, 'data', 'tmp')) : [])
  const serverLog = () => {
    const log = path.join(root, 'data', 'logs', 'server.log')
    return existsSync(log) ? readFileSync(log, 'utf8') : ''
  }

  it('T10.06 AC 1: 20,000 quote characters reach the stub whole and the message is not failed', async () => {
    store.apply((d) => {
      d.notebooks[0]!.instructions = '"'.repeat(20_000)
    })
    await sendAndWait(say('hello', ok))

    const [call] = recorded()
    expect(call!.args).not.toContain('--system-prompt')
    expect(call!.systemPrompt!.startsWith('"'.repeat(20_000) + '\n\n')).toBe(true)
    expect(call!.systemPrompt).toContain('How to answer')
    expect(book().chat!.messages[0]!.failed).toBeUndefined()
    expect(promptFiles()).toEqual([])
  })

  it('T10.06 AC 2: instructions of 40,000 characters saved before the cap are sent whole', async () => {
    const long = 'Rule. '.repeat(6_700).slice(0, 40_000).trim()
    store.apply((d) => {
      d.notebooks[0]!.instructions = long
    })
    await sendAndWait(say('hello', ok))

    expect(recorded()[0]!.systemPrompt!.startsWith(long)).toBe(true)
    expect(book().chat!.messages.at(-1)).toMatchObject({ from: 'assistant', text: 'Ok.' })
  })

  it('T10.06 AC 7: accents, quotes and an emoji reach the stub unchanged', async () => {
    const text = 'café "x" ñ 🙂'
    store.apply((d) => {
      d.notebooks[0]!.instructions = text
    })
    await sendAndWait(say('hello', ok))

    expect(recorded()[0]!.systemPrompt!.startsWith(text + '\n\n')).toBe(true)
  })

  it('T10.06 AC 4: when claude cannot start the message is marked failed, the reason is logged and the chat stays usable', async () => {
    bin = path.join(root, 'missing-claude.exe')
    const unhandled: unknown[] = []
    const onUnhandled = (e: unknown) => unhandled.push(e)
    process.on('unhandledRejection', onUnhandled)
    try {
      await sendAndWait(say('hello', ok))
      await until(() => serverLog().includes('Couldn\'t start Claude: ENOENT'))
      expect(book().chat!.messages[0]).toMatchObject({ from: 'you', failed: true })
      expect(promptFiles()).toEqual([])

      bin = STUB_CLAUDE
      await sendAndWait(say('hello', ok))
      expect(book().chat!.messages.at(-1)).toMatchObject({ from: 'assistant', text: 'Ok.' })
      await new Promise((r) => setTimeout(r, 50))
      expect(unhandled).toEqual([])
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  it('T10.06 AC 6: a claude that rejects the flag fails the message with the reason logged, nothing is retried on the command line', async () => {
    const env = { ...process.env, CC_CLAUDE_HOME: home, CC_CLAUDE_ARGS_LOG: calls, CC_STUB_REJECT_PROMPT_FILE: '1' }
    assistant = createAssistant({ store, home, cwd, claude: () => ({ bin, dataDir: path.join(root, 'data'), env }), now: () => clock, timeoutMs: 20_000 })
    await sendAndWait(say('hello', ok))

    await until(() => serverLog().includes('update Claude Code'))
    expect(book().chat!.messages[0]).toMatchObject({ from: 'you', failed: true })
    expect(recorded()).toHaveLength(1)
    expect(recorded()[0]!.args).not.toContain('--system-prompt')
    expect(promptFiles()).toEqual([])
  })
})

describe('assistant: after a crash and in the log', { timeout: 30_000 }, () => {
  const ok = { reply: 'Ok.', add: [], newClients: [] }
  const serverLog = () => {
    const log = path.join(root, 'data', 'logs', 'server.log')
    return existsSync(log) ? readFileSync(log, 'utf8') : ''
  }
  const start = (extraEnv: NodeJS.ProcessEnv = {}, timeoutMs = 20_000) =>
    createAssistant({ store, home, cwd, claude: () => ({ bin, dataDir: path.join(root, 'data'), env: { ...process.env, CC_CLAUDE_HOME: home, CC_CLAUDE_ARGS_LOG: calls, ...extraEnv } }), now: () => clock, timeoutMs })
  /** What the store held when the process died: a chat whose last message is Juan's. */
  const restart = (messages: NonNullable<Notebook['chat']>['messages']) => {
    store.apply((d) => {
      d.notebooks[0]!.chat = { cycle: '2026-10-20', sessionId: '11111111-1111-4111-8111-111111111111', messages }
    })
    assistant = start()
  }

  it('T10.07 AC 5: an unanswered message from before startup is marked failed', () => {
    restart([{ from: 'you', text: 'hello', at: 1 }])
    expect(book().chat!.messages).toEqual([{ from: 'you', text: 'hello', at: 1, failed: true }])
  })

  it('T10.07 AC 5: Try again after that gets an answer', async () => {
    restart([{ from: 'you', text: say('hello', ok), at: 1 }])
    await sendAndWait(say('hello', ok))
    expect(book().chat!.messages.map((m) => [m.from, m.failed])).toEqual([['you', undefined], ['assistant', undefined]])
    expect(book().chat!.messages[1]!.text).toBe('Ok.')
  })

  it('T10.07 AC 6: an answered or already failed chat is not written at startup', () => {
    for (const messages of [
      [{ from: 'you' as const, text: 'hi', at: 1 }, { from: 'assistant' as const, text: 'Hello', at: 2 }],
      [{ from: 'you' as const, text: 'hi', at: 1, failed: true }],
    ]) {
      restart(messages)
      const before = store.get()
      assistant = start()
      expect(store.get()).toBe(before)
      expect(book().chat!.messages).toEqual(messages)
    }
  })

  it('T10.07 a chat of an earlier week is left alone', () => {
    store.apply((d) => {
      d.notebooks[0]!.chat = { cycle: '2026-10-13', sessionId: '11111111-1111-4111-8111-111111111111', messages: [{ from: 'you', text: 'old', at: 1 }] }
    })
    const before = store.get()
    assistant = start()
    expect(store.get()).toBe(before)
  })

  it('T10.07 AC 7: a CLI-output failure logs kind and exit code, not the output', async () => {
    bin = path.join(root, 'echo-claude.mjs')
    writeFileSync(bin, "console.error('SECRET-ECHO hello'); process.exit(1)\n")
    await sendAndWait(say('hello', ok))
    await until(() => serverLog().includes('assistant call failed:'))
    expect(serverLog()).toContain('assistant call failed: exit (exit 1)')
    expect(serverLog()).not.toContain('SECRET-ECHO')
  })

  it('T10.07 AC 8: timeout and rejected prompt file keep their fixed log reason', async () => {
    assistant = start({}, 400)
    await sendAndWait('hello #scenario:slow')
    await until(() => serverLog().includes("Claude didn't answer within 0.4 s"))
    assistant = start({ CC_STUB_REJECT_PROMPT_FILE: '1' })
    await sendAndWait(say('again', ok))
    await until(() => serverLog().includes('Claude CLI does not accept --system-prompt-file; update Claude Code'))
  })
})

describe('assistant: undo a filed note', { timeout: 30_000 }, () => {
  it('T10.02 removes the note and marks its receipt undone, once', async () => {
    await sendAndWait(say('acme and globex', { reply: 'Filed both.', add: [{ client: 'Acme Corp', text: 'A.' }, { client: 'Globex', text: 'G.' }], newClients: [] }))
    const [a, g] = book().chat!.messages.at(-1)!.filed!

    expect(assistant.undoFiled(a!)).toEqual({ ok: true })
    expect(book().entries.map((e) => e.id)).toEqual([g])
    expect(book().chat!.messages.at(-1)!.undone).toEqual([a])
    expect(assistant.undoFiled(a!)).toEqual({ ok: true })
    expect(book().chat!.messages.at(-1)!.undone).toEqual([a])
  })

  it('T10.02 a note that was never filed by the Assistant is not removed', async () => {
    store.apply((d) => {
      d.notebooks[0]!.entries.push({ id: 'typed', clientId: 'c-acme', text: 'Typed by hand.', raw: 'Typed by hand.', at: 1, cycle: '2026-10-20' })
    })
    expect(assistant.undoFiled('typed')).toMatchObject({ ok: false, reason: 'unknown-entry' })
    expect(assistant.undoFiled('nope')).toMatchObject({ ok: false, reason: 'unknown-entry' })
    expect(book().entries).toHaveLength(1)
  })
})
