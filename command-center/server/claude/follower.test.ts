import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHarness, T0 } from '../../tests/follow-harness.ts'
import type { Harness } from '../../tests/follow-harness.ts'
import { project, task } from '../../tests/store-builders.ts'
import { NO_HOOKS, runCommand } from '../store/commands/index.ts'
import { createFollower, FIRST_MESSAGE_WAIT_MS, HOOK_RETRIES, HOOK_RETRY_MS, HOOK_SILENCE_MS } from './follower.ts'
import { APPROVE_STEP } from './status.ts'

let h: Harness
afterEach(async () => {
  vi.useRealTimers()
  await h.close()
})

const move = (id: string, status: string) => runCommand(h.store, { type: 'task.move', payload: { id, status }, expect: { status: h.task(id).status } }, Date.now(), NO_HOOKS)

describe('follower: following a linked session', () => {
  it('AC 1: a finished turn moves the task to the top of In review with the final message, once', async () => {
    h = await createHarness()
    h.linked('a')
    h.linked('other', { status: 'review', order: 5 })
    h.say('cli-a', 'user', T0)
    h.say('cli-a', 'finish', T0 + 1000)
    await h.poll()
    await h.poll()
    const a = h.task('a')
    expect(a.status).toBe('review')
    expect(a.order).toBeLessThan(h.task('other').order)
    expect(a.session?.finalText).toMatch(/^Done\./)
    expect(a.history.at(-1)).toMatchObject({ status: 'review', text: 'Moved to In review by Claude' })
    expect(h.events).toEqual([{ kind: 'finished', taskId: 'a', at: expect.any(Number) }])
    expect(h.live.find((m) => m.taskId === 'a')).toMatchObject({ state: 'finished', lastActivityAt: T0 + 1000 })
  })

  it('a question moves it to Waiting for you with the whole question, and raises one question event per askedAt', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'ask', T0)
    await h.poll()
    await h.poll()
    await h.poll()
    expect(h.task('a')).toMatchObject({ status: 'waiting', session: { question: expect.stringMatching(/Which one do you want\?$/), askedAt: expect.any(Number) } })
    expect(h.events).toEqual([{ kind: 'question', taskId: 'a', askedAt: h.task('a').session!.askedAt }])
  })

  it('new activity after a finish moves it back to In progress and clears the final message', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'finish', T0)
    await h.poll()
    h.say('cli-a', 'work', T0 + 5000)
    await h.poll()
    expect(h.task('a').status).toBe('progress')
    expect(h.task('a').session).not.toHaveProperty('finalText')
    expect(h.live.at(-1)).toMatchObject({ state: 'working', activity: 'Searching for x' })
  })

  it('a second question after the first is answered raises a second event', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'ask', T0)
    await h.poll()
    h.say('cli-a', 'work', T0 + 1000)
    await h.poll()
    h.say('cli-a', 'ask', T0 + 2000, { text: 'And which colour should the toggle be?' })
    await h.poll()
    expect(h.events.map((e) => e.kind)).toEqual(['question', 'question'])
  })

  it('a task with no transcript yet is left alone, and has no live entry', async () => {
    h = await createHarness()
    h.linked('a')
    await h.poll()
    expect(h.task('a').status).toBe('progress')
    expect(h.live).toEqual([])
  })

  it('a desktop session quiet for 45 s asks for approval (R-CL-22)', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'work', T0, { entrypoint: 'claude-desktop' })
    h.clock.now = T0 + 60_000
    await h.poll()
    expect(h.task('a')).toMatchObject({ status: 'waiting', session: { question: 'Approve the step in Claude' } })
  })

  it('a stopped background run is not followed', async () => {
    h = await createHarness()
    h.linked('a', { status: 'waiting' }, { kind: 'background', stopped: { by: 'you', at: T0 } })
    h.say('cli-a', 'work', T0 + 1000)
    await h.poll()
    expect(h.task('a').status).toBe('waiting')
  })

  it('tasks without a session, and general tasks, are ignored', async () => {
    h = await createHarness()
    h.seed([project('p')], [task({ id: 'plain', projectId: 'p' }), task({ id: 'gen', status: 'progress' })])
    await h.poll()
    expect(h.store.get().tasks.map((t) => `${t.id}:${t.status}`)).toEqual(['plain:pending', 'gen:progress'])
  })

  it('T15.06 skips app sessions owned by the manager', async () => {
    h = await createHarness()
    h.linked('a', {}, { kind: 'app', appSessionId: 's-a' })
    h.say('cli-a', 'user', T0)
    h.say('cli-a', 'finish', T0 + 1000)
    const managed = new Set(['s-a'])
    const events: unknown[] = []
    const live: unknown[] = []
    const follower = createFollower({ store: h.store, home: h.home, desktopDir: () => undefined, publishLive: (m) => live.push(m), publishEvent: (e) => events.push(e), managed: (id) => managed.has(id), log: () => undefined })
    await follower.nudge()
    expect(h.task('a').status).toBe('progress')
    expect([live, events]).toEqual([[], []])
    // Once the manager lets go of the session, its transcript is followed like any other.
    managed.clear()
    await follower.nudge()
    await follower.nudge()
    expect(h.task('a').status).toBe('review')
    await follower.stop()
  })

  it('AC 3: a new follower on the same store follows at once and raises nothing again', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'ask', T0)
    await h.poll()
    h.events.length = 0
    await h.follower.stop()
    const restarted = createFollower({ store: h.store, home: h.home, desktopDir: () => undefined, publishLive: () => undefined, publishEvent: (e) => h.events.push(e) })
    await restarted.nudge()
    expect(h.events).toEqual([])
    h.say('cli-a', 'finish', T0 + 9000)
    await restarted.nudge()
    expect(h.task('a').status).toBe('review')
    expect(h.events.map((e) => e.kind)).toEqual(['finished'])
    await restarted.stop()
  })
})

describe('follower: Juan moved the card (Q-004, R-CL-26)', () => {
  it('AC 2: a finished task dragged to Pending stays there until the transcript has new activity, then follows it', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'finish', T0)
    await h.poll()
    move('a', 'pending')
    for (let i = 0; i < 4; i++) await h.poll()
    expect(h.task('a').status).toBe('pending')
    h.say('cli-a', 'work', Date.now() + 5000)
    await h.poll()
    expect(h.task('a').status).toBe('progress')
    expect(h.task('a').session).not.toHaveProperty('manualMoveAt')
  })

  it('a manual move to the lane the activity means is released by the activity, with no other change', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'work', T0)
    move('a', 'pending')
    move('a', 'progress')
    expect(h.task('a').session?.manualMoveAt).toBeDefined()
    h.say('cli-a', 'work', Date.now() + 5000)
    await h.poll()
    expect(h.task('a').status).toBe('progress')
    expect(h.task('a').session).not.toHaveProperty('manualMoveAt')
  })

  it('AC 4: a Done task stays linked and in Done; moved out of Done it is followed again', async () => {
    h = await createHarness()
    h.linked('a', { status: 'waiting' })
    h.say('cli-a', 'ask', T0)
    await h.poll()
    move('a', 'done')
    h.say('cli-a', 'finish', T0 + 1000)
    await h.poll()
    expect(h.task('a')).toMatchObject({ status: 'done', session: { cliSessionId: 'cli-a' } })
    move('a', 'pending')
    await h.poll()
    expect(h.task('a').status).toBe('pending')
    h.say('cli-a', 'work', Date.now() + 5000)
    await h.poll()
    expect(h.task('a').status).toBe('progress')
  })

  it('a Done task with no manual move (a hand-edited file) moves only on activity after doneAt', async () => {
    h = await createHarness()
    h.linked('a', { status: 'done', doneAt: T0 + 10_000 })
    h.say('cli-a', 'finish', T0 + 5000)
    await h.poll()
    expect(h.task('a').status).toBe('done')
    h.say('cli-a', 'work', T0 + 20_000)
    await h.poll()
    expect(h.task('a').status).toBe('progress')
    expect(h.task('a')).not.toHaveProperty('doneAt')
  })

  it('a move Juan makes during a poll is not overwritten by it', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'finish', T0)
    const poll = h.poll()
    move('a', 'pending')
    await poll
    expect(h.task('a').status).toBe('pending')
    await h.poll()
    expect(h.task('a').status).toBe('pending')
  })
})

describe('follower: archived projects (Q-039)', () => {
  it('AC 5: the card moves, but no question event is raised and the live entry is quiet', async () => {
    h = await createHarness()
    h.seed([project('old', { closedAt: T0 })], [task({ id: 'a', projectId: 'old', status: 'progress', session: { kind: 'desktop', folder: h.cwd, prompt: 'p', startedAt: T0, cliSessionId: 'cli-a' } })])
    h.say('cli-a', 'ask', T0)
    await h.poll()
    expect(h.task('a')).toMatchObject({ status: 'waiting', session: { question: expect.any(String) } })
    expect(h.events).toEqual([])
    expect(h.live.at(-1)).toMatchObject({ state: 'waiting', quiet: true })
    h.say('cli-a', 'finish', T0 + 5000)
    await h.poll()
    expect(h.events).toEqual([])
  })
})

describe('follower: live messages', () => {
  it('are sent only when an entry changes, and end with state none when the task goes', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'work', T0)
    await h.poll()
    await h.poll()
    expect(h.live).toHaveLength(1)
    expect(h.live[0]).toMatchObject({ taskId: 'a', state: 'working', startedAt: T0, activity: 'Searching for x' })
    h.store.apply((d) => void (d.tasks = d.tasks.filter((t) => t.id !== 'a')))
    await h.poll()
    expect(h.live.at(-1)).toEqual({ taskId: 'a', state: 'none' })
    expect(h.follower.live.all()).toEqual({})
  })
})

describe('follower: timing', () => {
  it('start polls at once, then every 3 s; stop ends it', async () => {
    h = await createHarness()
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    h.linked('a')
    h.say('cli-a', 'ask', T0)
    h.follower.start()
    await vi.waitFor(() => expect(h.task('a').status).toBe('waiting'))
    h.say('cli-a', 'work', Date.now() + 5000)
    await vi.advanceTimersByTimeAsync(2900)
    expect(h.task('a').status).toBe('waiting')
    await vi.advanceTimersByTimeAsync(200)
    await vi.waitFor(() => expect(h.task('a').status).toBe('progress'))
    await h.follower.stop()
    h.say('cli-a', 'finish', Date.now() + 9000)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(h.task('a').status).toBe('progress')
  })

  it('nudges during a poll are coalesced into one more poll', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'finish', T0)
    await Promise.all([h.poll(), h.poll(), h.poll()])
    expect(h.task('a').status).toBe('review')
  })
})

describe('follower: linking pending desktop launches (R-CL-11, R-CL-12)', () => {
  const launch = (id: string, at: number, prompt = `Prompt ${id}`) => h.linked(id, { status: 'progress' }, { cliSessionId: undefined, launch: { at }, prompt, startedAt: at })

  it('links a record in the folder, stores both ids, drops the launch, and follows it in the same poll', async () => {
    h = await createHarness()
    launch('a', T0)
    h.record(1, { cliSessionId: 'cli-new', createdAt: T0 + 3000 })
    h.say('cli-new', 'finish', T0 + 4000, { entrypoint: 'claude-desktop' })
    await h.poll()
    expect(h.task('a').session).toMatchObject({ cliSessionId: 'cli-new', desktopSessionId: expect.stringMatching(/^local_00000001/) })
    expect(h.task('a').session).not.toHaveProperty('launch')
    expect(h.task('a').status).toBe('review')
  })

  it('stays pending, with no expiry, until a session appears (Q-024)', async () => {
    h = await createHarness()
    launch('a', 1)
    await h.poll()
    expect(h.task('a').session).toMatchObject({ launch: { at: 1 } })
    h.record(1, { cliSessionId: 'cli-new', createdAt: Date.now() })
    await h.poll()
    expect(h.task('a').session?.cliSessionId).toBe('cli-new')
  })

  it('a card moved out of In progress has no session, so a record appearing later links nothing (Q-043)', async () => {
    h = await createHarness()
    launch('a', T0)
    h.store.apply((d) => void delete d.tasks.find((t) => t.id === 'a')!.session)
    h.record(1, { cliSessionId: 'cli-new', createdAt: T0 + 3000 })
    await h.poll()
    expect(h.task('a').session).toBeUndefined()
  })

  it('AC 6: a task linked with only cliSessionId gets desktopSessionId once its record appears', async () => {
    h = await createHarness()
    h.linked('a')
    await h.poll()
    expect(h.task('a').session?.desktopSessionId).toBeUndefined()
    h.record(7, { cliSessionId: 'cli-a', createdAt: T0 })
    await h.poll()
    expect(h.task('a').session?.desktopSessionId).toMatch(/^local_00000007/)
  })

  it("AC 7: with two launches in one folder, the session whose first message is B's prompt links to B and A stays pending", async () => {
    h = await createHarness()
    launch('a', T0, 'Fix the calendar refresh')
    launch('b', T0 + 1000, 'Write the release notes')
    h.say('cli-new', 'user', T0 + 5000, { text: 'Write the release notes', entrypoint: 'claude-desktop' })
    h.record(1, { cliSessionId: 'cli-new', createdAt: T0 + 5000 })
    await h.poll()
    expect(h.task('b').session?.cliSessionId).toBe('cli-new')
    expect(h.task('a').session).toMatchObject({ launch: { at: T0 } })
    expect(h.task('a').session?.cliSessionId).toBeUndefined()
  })

  it('AC 7: a prompt Juan edited in Claude desktop still matches when one is the start of the other', async () => {
    h = await createHarness()
    launch('a', T0, 'Fix the calendar refresh\n\nDetails of the fix')
    launch('b', T0 + 1000, 'Write the release notes\n\nFor v1')
    h.say('cli-new', 'user', T0 + 5000, { text: 'Write the release notes', entrypoint: 'claude-desktop' })
    h.record(1, { cliSessionId: 'cli-new', createdAt: T0 + 5000 })
    await h.poll()
    expect(h.task('b').session?.cliSessionId).toBe('cli-new')
    expect(h.task('a').session).toHaveProperty('launch')
  })

  it('AC 8: when no prompt matches, the oldest launch gets the session', async () => {
    h = await createHarness()
    launch('b', T0 + 1000, 'Write the release notes')
    launch('a', T0, 'Fix the calendar refresh')
    h.say('cli-new', 'user', T0 + 5000, { text: 'Something I typed myself', entrypoint: 'claude-desktop' })
    h.record(1, { cliSessionId: 'cli-new', createdAt: T0 + 5000 })
    await h.poll()
    expect(h.task('a').session?.cliSessionId).toBe('cli-new')
    expect(h.task('b').session).toHaveProperty('launch')
  })

  it('waits for the first message of a new session when launches share the folder, then falls back to order', async () => {
    h = await createHarness()
    launch('a', T0, 'Fix the calendar refresh')
    launch('b', T0 + 1000, 'Write the release notes')
    h.record(1, { cliSessionId: 'cli-new', createdAt: Date.now() })
    await h.poll()
    expect(h.task('a').session?.cliSessionId).toBeUndefined()
    h.clock.now = Date.now() + FIRST_MESSAGE_WAIT_MS + 1000
    await h.poll()
    expect(h.task('a').session?.cliSessionId).toBe('cli-new')
  })

  it('a single launch links without waiting for a first message', async () => {
    h = await createHarness()
    launch('a', T0)
    h.record(1, { cliSessionId: 'cli-new', createdAt: Date.now() })
    await h.poll()
    expect(h.task('a').session?.cliSessionId).toBe('cli-new')
  })

  it('falls back to the desktop transcript scan when there is no record', async () => {
    h = await createHarness()
    launch('a', T0)
    h.say('cli-scan', 'user', Date.now(), { text: 'hello', entrypoint: 'claude-desktop' })
    await h.poll()
    expect(h.task('a').session?.cliSessionId).toBe('cli-scan')
  })
})

describe('follower: hook events (T12.04, R-CL-27)', () => {
  const launch = (id: string, at: number) => h.linked(id, { status: 'progress' }, { cliSessionId: undefined, launch: { at }, prompt: `Prompt ${id}`, startedAt: at })
  const SESSION = 'cli-hooked'
  const event = (name: string, sessionId = SESSION, extra: { notificationType?: string; cwd?: string } = {}) => h.hooks.take({ event: name, sessionId, cwd: h.cwd, ...extra }, Date.now())

  it('T12.04 first event of any type counts as the start: a Stop links the launch through its record before the next poll', async () => {
    h = await createHarness()
    launch('a', T0)
    h.record(1, { cliSessionId: SESSION, createdAt: T0 + 3000 })
    expect(event('Stop').first).toBe(true)
    // The follower is not started, so nothing but this event can link it.
    await h.follower.hookEvent(SESSION)
    expect(h.task('a').session).toMatchObject({ cliSessionId: SESSION, desktopSessionId: expect.stringMatching(/^local_00000001/) })
    expect(h.task('a').session).not.toHaveProperty('launch')
    expect(h.waits).toEqual([])
  })

  it('T12.04 a SessionStart for a session with no desktop record never links, even in the launch folder (negative)', async () => {
    h = await createHarness()
    launch('a', T0)
    event('SessionStart', 'terminal-session')
    await h.follower.hookEvent('terminal-session')
    expect(h.task('a').session).toHaveProperty('launch')
    expect(h.task('a').session?.cliSessionId).toBeUndefined()
  })

  it('T12.04 retries the record read 4 times at 250 ms, then falls back to polling', async () => {
    h = await createHarness()
    launch('a', T0)
    event('SessionStart')
    await h.follower.hookEvent(SESSION)
    expect(h.waits).toEqual(Array(HOOK_RETRIES).fill(HOOK_RETRY_MS))
    expect([HOOK_RETRIES, HOOK_RETRY_MS]).toEqual([4, 250])
    expect(h.task('a').session).toHaveProperty('launch')
    // The record turns up later: the normal poll links it.
    h.record(1, { cliSessionId: SESSION, createdAt: Date.now() })
    await h.poll()
    expect(h.task('a').session?.cliSessionId).toBe(SESSION)
  })

  it('T12.04 stops retrying as soon as the record is read', async () => {
    h = await createHarness()
    launch('a', T0)
    event('SessionStart')
    h.onWait = (n) => {
      if (n === 2) h.record(1, { cliSessionId: SESSION, createdAt: Date.now() })
    }
    await h.follower.hookEvent(SESSION)
    expect(h.waits).toEqual([HOOK_RETRY_MS, HOOK_RETRY_MS])
    expect(h.task('a').session?.cliSessionId).toBe(SESSION)
  })

  it('T12.04 an event for a session with no pending launch polls once and does not wait', async () => {
    h = await createHarness()
    h.linked('a')
    event('Stop', 'somebody-else')
    await h.follower.hookEvent('somebody-else')
    expect(h.waits).toEqual([])
  })

  it('T12.04 a permission_prompt Notification moves a linked desktop task to Waiting at once; idle_prompt does not', async () => {
    h = await createHarness()
    h.linked('a', {}, { cliSessionId: SESSION })
    h.say(SESSION, 'work', T0, { entrypoint: 'claude-desktop' })
    event('UserPromptSubmit')
    await h.follower.hookEvent(SESSION)
    expect(h.task('a').status).toBe('progress')

    event('Notification', SESSION, { notificationType: 'idle_prompt' })
    await h.follower.hookEvent(SESSION)
    expect(h.task('a').status).toBe('progress')

    event('Notification', SESSION, { notificationType: 'permission_prompt' })
    await h.follower.hookEvent(SESSION)
    expect(h.task('a')).toMatchObject({ status: 'waiting', session: { question: APPROVE_STEP } })
    expect(h.events).toEqual([{ kind: 'question', taskId: 'a', askedAt: expect.any(Number) }])

    // A later idle_prompt must not take the open prompt away.
    event('Notification', SESSION, { notificationType: 'idle_prompt' })
    await h.follower.hookEvent(SESSION)
    expect(h.task('a').status).toBe('waiting')
  })

  describe('"Installed, but no events received" (noEventsSince)', () => {
    const install = () => h.store.apply((d) => void (d.meta.hooks = { state: 'installed', at: T0 }))

    it('T12.04 is set while a followed session ran with no hook event, and cleared when it sends one', async () => {
      h = await createHarness()
      install()
      h.linked('a', {}, { cliSessionId: SESSION })
      h.say(SESSION, 'work', T0 + 1000, { entrypoint: 'claude-desktop' })
      h.clock.now = T0 + 1000 + HOOK_SILENCE_MS - 1
      await h.poll()
      expect(h.store.get().meta.hooks?.noEventsSince).toBeUndefined()
      h.clock.now = T0 + 1000 + HOOK_SILENCE_MS + 1
      await h.poll()
      expect(h.store.get().meta.hooks).toMatchObject({ state: 'installed', noEventsSince: T0 })
      event('UserPromptSubmit')
      await h.poll()
      expect(h.store.get().meta.hooks?.noEventsSince).toBeUndefined()
    })

    it('T12.04 stays unset for a session that moved before the hooks were installed, and when none is installed', async () => {
      h = await createHarness()
      h.linked('a', {}, { cliSessionId: SESSION })
      h.say(SESSION, 'work', T0 - 5000, { entrypoint: 'claude-desktop' })
      h.clock.now = T0 + 60_000
      await h.poll()
      install()
      await h.poll()
      expect(h.store.get().meta.hooks?.noEventsSince).toBeUndefined()
    })
  })
})

describe('follower: a reply saved before the transcript moves (BUG-078)', () => {
  /** A task Juan just answered: In progress, the reply saved at `repliedAt`, the transcript still ending with the old question. */
  async function replied(repliedAt: number) {
    h = await createHarness()
    h.linked('a', { status: 'waiting' })
    h.say('cli-a', 'ask', T0)
    await h.poll()
    h.events.length = 0
    h.store.apply((draft) => {
      const t = draft.tasks.find((x) => x.id === 'a')!
      t.status = 'progress'
      delete t.session!.question
      delete t.session!.askedAt
      t.session!.repliedAt = repliedAt
      return true
    })
  }

  it('a reply saved before the transcript moves keeps the task In progress and raises no question', async () => {
    await replied(T0 + 5000)
    for (let i = 0; i < 3; i++) await h.poll()
    expect(h.task('a').status).toBe('progress')
    expect(h.events).toEqual([])
    expect(h.task('a').history.map((e) => e.text)).not.toContain('Moved to Waiting for you by Claude')
    expect(h.task('a').session?.repliedAt).toBe(T0 + 5000)
  })

  it('activity after the reply is followed again: a final message moves to In review and clears repliedAt', async () => {
    await replied(T0 + 5000)
    h.say('cli-a', 'user', T0 + 6000)
    h.say('cli-a', 'finish', T0 + 7000)
    await h.poll()
    expect(h.task('a').status).toBe('review')
    expect(h.task('a').session).not.toHaveProperty('repliedAt')
    expect(h.events.map((e) => e.kind)).toEqual(['finished'])
  })

  it('a new question after the reply moves to Waiting with one question event', async () => {
    await replied(T0 + 5000)
    h.say('cli-a', 'user', T0 + 6000)
    h.say('cli-a', 'ask', T0 + 7000, { text: 'And which colour should the toggle be?' })
    await h.poll()
    await h.poll()
    expect(h.task('a')).toMatchObject({ status: 'waiting', session: { question: 'And which colour should the toggle be?' } })
    expect(h.task('a').session).not.toHaveProperty('repliedAt')
    expect(h.events.map((e) => e.kind)).toEqual(['question'])
  })

  it('a transcript whose last activity equals repliedAt moves nothing', async () => {
    await replied(T0)
    await h.poll()
    expect(h.task('a').status).toBe('progress')
    expect(h.events).toEqual([])
  })

  it('a manual move after a reply sticks until new activity', async () => {
    await replied(T0 + 5000)
    move('a', 'pending')
    for (let i = 0; i < 3; i++) await h.poll()
    expect(h.task('a').status).toBe('pending')
    h.say('cli-a', 'finish', Date.now() + 5000)
    await h.poll()
    expect(h.task('a').status).toBe('review')
  })
})
