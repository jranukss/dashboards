import { mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { claudeSession, task } from '../../../tests/store-builders.ts'
import { tempFolder } from '../../../tests/fixtures/sandbox.ts'
import type { SessionEvent } from '../../../shared/live.ts'
import type { Status } from '../../../shared/model.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import type { HookPayload } from '../hooks/events.ts'
import { createLiveMap } from '../live.ts'
import { createTerminalStatus } from './status.ts'
import type { TerminalStatus } from './status.ts'
import type { PtyManager } from './manager.ts'

// T17.03: hook events (and, without hooks, the transcript) move the task of a session that runs in a terminal.
const CLAUDE = 'c-terminal'
const NEW_CLAUDE = 'c-after-clear'
let root = ''
let store: Store
let events: SessionEvent[]
let follows: [string, string][]
let hooksInstalled: boolean
let homes: string[]
let status: TerminalStatus

const sessions = [claudeSession({ id: 's1', claudeSessionId: CLAUDE, owner: { kind: 'task', taskId: 't1' }, view: 'terminal' })]
const taskRow = (over: { status?: Status } = {}) => task({ id: 't1', projectId: 'p', status: over.status ?? 'pending', session: { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 's1' } })

beforeEach(async () => {
  root = tempFolder('cc-term-status-')
  mkdirSync(path.join(root, 'projects', 'p'), { recursive: true })
  events = []
  follows = []
  hooksInstalled = true
  homes = [root]
  store = await openStore({ load: async () => ({ ...emptyStore(), tasks: [taskRow()], sessions: structuredClone(sessions) }), save: async () => {}, watch: () => () => {} } as never)
  status = createTerminalStatus({
    store,
    live: createLiveMap(() => {}),
    homes: () => homes,
    terminals: () => ({ follow: (id: string, claude: string) => (follows.push([id, claude]), true) }) as unknown as PtyManager,
    hooksInstalled: () => hooksInstalled,
    publishEvent: (event) => events.push(event),
    wait: async () => {},
    pollMs: 20,
  })
  status.started('s1')
})
afterEach(async () => {
  status.stop()
  await store.close()
  rmSync(root, { recursive: true, force: true })
})

const hook = (event: string, over: Partial<HookPayload> = {}) => status.hook({ event, sessionId: CLAUDE, ...over })
const taskNow = () => store.get().tasks[0]!
const sessionNow = () => store.get().sessions[0]!

/** Claude's transcript with a user line and then `lines` of assistant output. */
function transcript(id: string, assistant: object[]) {
  const user = { type: 'user', message: { role: 'user', content: 'Go' } }
  const lines = [user, ...assistant.map((content) => ({ type: 'assistant', message: { role: 'assistant', content: [content] } }))]
  writeFileSync(path.join(root, 'projects', 'p', `${id}.jsonl`), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
}
const text = (value: string) => ({ type: 'text', text: value })

describe('terminal status from hooks', () => {
  it('AC 1: UserPromptSubmit for the session moves the task to In progress', async () => {
    await hook('UserPromptSubmit')
    expect(taskNow().status).toBe('progress')
    expect(sessionNow().state).toBe('working')
    expect(events).toEqual([])
  })

  it('AC 2: a permission prompt moves it to Waiting for you with the C-ASK-4 line and one question event', async () => {
    await hook('UserPromptSubmit')
    await hook('Notification', { notificationType: 'permission_prompt', tool: 'WebFetch' })
    await hook('Notification', { notificationType: 'permission_prompt', tool: 'WebFetch' })
    expect(taskNow().status).toBe('waiting')
    expect(taskNow().session?.question).toBe('Use WebFetch?')
    expect(sessionNow()).toMatchObject({ state: 'waiting', question: 'Use WebFetch?', asking: 'permission' })
    expect(events.filter((e) => e.kind === 'question')).toHaveLength(1)
  })

  it('AC 2: a permission prompt that names no tool says "Use a tool?"; a notification of another type changes nothing', async () => {
    await hook('Notification', { notificationType: 'idle_prompt' })
    expect(taskNow().status).toBe('pending')
    await hook('Notification', { notificationType: 'permission_prompt' })
    expect(taskNow().session?.question).toBe('Use a tool?')
  })

  it('AC 3: Stop with a transcript that ends in a final message moves it to In review with that message and one finished event', async () => {
    await hook('UserPromptSubmit')
    transcript(CLAUDE, [text('All done: the copy is fixed.')])
    await hook('Stop')
    expect(taskNow().status).toBe('review')
    expect(taskNow().session?.finalText).toBe('All done: the copy is fixed.')
    expect(sessionNow()).toMatchObject({ state: 'idle', finalText: 'All done: the copy is fixed.' })
    expect(events).toEqual([{ kind: 'finished', taskId: 't1', at: expect.any(Number) }])
  })

  it('T21.04 AC 2: a session on an account goes Waiting and back, reading the transcript from the account home', async () => {
    const account = path.join(root, 'account home')
    mkdirSync(path.join(account, 'projects', 'p'), { recursive: true })
    homes = [root, account]
    store.apply((d) => void (d.sessions[0]!.accountId = 'acc-work0001'))
    await hook('UserPromptSubmit')
    await hook('Notification', { notificationType: 'permission_prompt', tool: 'Bash', transcriptPath: path.join(root, 'projects', 'p', `${CLAUDE}.jsonl`) })
    expect(taskNow().status).toBe('waiting')
    await hook('UserPromptSubmit')
    expect(taskNow().status).toBe('progress')
    const line = { type: 'assistant', message: { role: 'assistant', content: [text('Done on the second account.')] } }
    writeFileSync(path.join(account, 'projects', 'p', `${CLAUDE}.jsonl`), JSON.stringify(line) + '\n')
    await hook('Stop')
    expect(taskNow()).toMatchObject({ status: 'review' })
    expect(taskNow().session?.finalText).toBe('Done on the second account.')
  })

  it('AC 4: Stop with a final message that ends in a question moves it to Waiting for you with it', async () => {
    await hook('UserPromptSubmit')
    transcript(CLAUDE, [text('I fixed it. Should I also update the tests?')])
    await hook('Stop')
    expect(taskNow().status).toBe('waiting')
    expect(taskNow().session?.question).toBe('I fixed it. Should I also update the tests?')
    expect(events.filter((e) => e.kind === 'question')).toHaveLength(1)
  })

  it('AC 5 (negative): a hook for another session id changes nothing', async () => {
    await hook('UserPromptSubmit', { sessionId: 'fx-other' })
    await hook('Notification', { sessionId: 'fx-other', notificationType: 'permission_prompt' })
    await hook('Stop', { sessionId: 'fx-other' })
    expect(taskNow()).toMatchObject({ status: 'pending' })
    expect(sessionNow().state).toBe('idle')
    expect(events).toEqual([])
  })

  it('a hook for a session with no terminal open changes nothing', async () => {
    status.ended('s1')
    await hook('UserPromptSubmit')
    expect(taskNow().status).toBe('pending')
  })

  it('AC 7: the terminal ending marks the session stopped and the task keeps its status', async () => {
    await hook('UserPromptSubmit')
    status.ended('s1')
    expect(sessionNow().state).toBe('stopped')
    expect(taskNow().status).toBe('progress')
    expect(events).toEqual([])
  })

  it('a Stop for a turn that was interrupted (no final message) leaves the task where it is and the session idle', async () => {
    await hook('UserPromptSubmit')
    transcript(CLAUDE, [{ type: 'tool_use', name: 'Bash', input: { command: 'npm test' } }])
    await hook('Stop')
    expect(taskNow().status).toBe('progress')
    expect(sessionNow().state).toBe('idle')
  })

  it('a Stop reads the transcript again when the final message is not on disk yet', async () => {
    await hook('UserPromptSubmit')
    transcript(CLAUDE, [{ type: 'tool_use', name: 'Bash', input: { command: 'npm test' } }])
    let waits = 0
    const slow = createTerminalStatus({ store, live: createLiveMap(() => {}), homes: () => [root], terminals: () => undefined, hooksInstalled: () => true, publishEvent: (e) => events.push(e), wait: async () => void (++waits === 2 && transcript(CLAUDE, [text('Now it is done.')])) })
    slow.started('s1')
    await slow.hook({ event: 'Stop', sessionId: CLAUDE })
    slow.stop()
    expect(waits).toBe(2)
    expect(taskNow()).toMatchObject({ status: 'review', session: { finalText: 'Now it is done.' } })
  })

  it('Juan moving the card sticks until Claude shows activity after it', async () => {
    store.apply((draft) => {
      draft.tasks[0]!.status = 'done'
      draft.tasks[0]!.doneAt = Date.now() + 60_000
    })
    await hook('UserPromptSubmit')
    expect(taskNow().status).toBe('done')
  })
})

describe('terminal status follows /clear and /resume (Should)', () => {
  const start = (over: Partial<HookPayload>) => status.hook({ event: 'SessionStart', sessionId: NEW_CLAUDE, source: 'clear', appSession: 's1', ...over })

  it('AC 8: SessionStart with source clear, a new id and CC_APP_SESSION asks the terminal to follow the new id', async () => {
    await start({})
    expect(follows).toEqual([['s1', NEW_CLAUDE]])
    await start({ source: 'resume' })
    expect(follows).toHaveLength(2)
  })

  it('AC 8 (negative): without CC_APP_SESSION, another source or the same id, nothing changes', async () => {
    await start({ appSession: undefined })
    await start({ source: 'startup' })
    await start({ sessionId: CLAUDE })
    await start({ appSession: 's-other' })
    expect(follows).toEqual([])
  })
})

describe('terminal status without hooks (the transcript poll)', () => {
  beforeEach(() => {
    hooksInstalled = false
  })

  it('AC 6: the poll moves the task to In review within the poll time of the final message being written', async () => {
    transcript(CLAUDE, [text('Finished the change.')])
    await vi.waitFor(() => expect(taskNow().status).toBe('review'), { timeout: 2000 })
    expect(taskNow().session?.finalText).toBe('Finished the change.')
    expect(events.filter((e) => e.kind === 'finished')).toHaveLength(1)
  })

  it('moves it to In progress while the transcript shows a step running, and to Waiting for a final question', async () => {
    transcript(CLAUDE, [{ type: 'tool_use', name: 'Bash', input: { command: 'npm test' } }])
    await vi.waitFor(() => expect(taskNow().status).toBe('progress'), { timeout: 2000 })
    transcript(CLAUDE, [text('Which one do you want?')])
    await vi.waitFor(() => expect(taskNow().status).toBe('waiting'), { timeout: 2000 })
  })

  it('ignores a transcript last touched before the terminal opened, and acts on one touched after', async () => {
    status.stop()
    status = createTerminalStatus({ store, live: createLiveMap(() => {}), homes: () => [root], terminals: () => undefined, hooksInstalled: () => false, publishEvent: (e) => events.push(e), pollMs: 20 })
    transcript(CLAUDE, [text('Finished long ago.')])
    const old = new Date(Date.now() - 3_600_000)
    utimesSync(path.join(root, 'projects', 'p', `${CLAUDE}.jsonl`), old, old)
    status.started('s1')
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(taskNow().status, 'an old transcript').toBe('pending')
    transcript(CLAUDE, [text('Finished just now.')])
    await vi.waitFor(() => expect(taskNow()).toMatchObject({ status: 'review', session: { finalText: 'Finished just now.' } }), { timeout: 2000 })
  })

  it('an unchanged transcript is not read as news again: a card Juan moved back stays put', async () => {
    transcript(CLAUDE, [text('Finished the change.')])
    await vi.waitFor(() => expect(taskNow().status).toBe('review'), { timeout: 2000 })
    store.apply((draft) => void (draft.tasks[0]!.status = 'progress'))
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(taskNow().status).toBe('progress')
  })

  it('does not poll once hooks are installed', async () => {
    hooksInstalled = true
    transcript(CLAUDE, [text('Finished.')])
    await new Promise((resolve) => setTimeout(resolve, 120))
    expect(taskNow().status).toBe('pending')
  })
})
