import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHarness, T0 } from '../../tests/follow-harness.ts'
import type { Harness } from '../../tests/follow-harness.ts'
import { project, task } from '../../tests/store-builders.ts'
import { NO_HOOKS, runCommand } from '../store/commands/index.ts'
import { createFollower, HOOK_SILENCE_MS } from './follower.ts'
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
    const follower = createFollower({ store: h.store, home: h.home, publishLive: (m) => live.push(m), publishEvent: (e) => events.push(e), managed: (id) => managed.has(id), log: () => undefined })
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
    const restarted = createFollower({ store: h.store, home: h.home, publishLive: () => undefined, publishEvent: (e) => h.events.push(e) })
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
    h.seed([project('old', { closedAt: T0 })], [task({ id: 'a', projectId: 'old', status: 'progress', session: { kind: 'app', appSessionId: 's-a', folder: h.cwd, prompt: 'p', startedAt: T0, cliSessionId: 'cli-a' } })])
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

describe('follower: hook events (T12.04, R-CL-27)', () => {
  const SESSION = 'cli-hooked'
  const event = (name: string, sessionId = SESSION, extra: { notificationType?: string; cwd?: string } = {}) => h.hooks.take({ event: name, sessionId, cwd: h.cwd, ...extra }, Date.now())

  it('T12.04 an event nudges the follower to poll once, and the poll reads what the files say', async () => {
    h = await createHarness()
    h.linked('a')
    h.say('cli-a', 'finish', T0)
    event('Stop', 'cli-a')
    await h.follower.nudge()
    expect(h.task('a').status).toBe('review')
  })

  it('T12.04 a permission_prompt Notification moves a linked task to Waiting at once; idle_prompt does not', async () => {
    h = await createHarness()
    h.linked('a', {}, { cliSessionId: SESSION })
    h.say(SESSION, 'work', T0)
    event('UserPromptSubmit')
    await h.follower.nudge()
    expect(h.task('a').status).toBe('progress')

    event('Notification', SESSION, { notificationType: 'idle_prompt' })
    await h.follower.nudge()
    expect(h.task('a').status).toBe('progress')

    event('Notification', SESSION, { notificationType: 'permission_prompt' })
    await h.follower.nudge()
    expect(h.task('a')).toMatchObject({ status: 'waiting', session: { question: APPROVE_STEP } })
    expect(h.events).toEqual([{ kind: 'question', taskId: 'a', askedAt: expect.any(Number) }])

    // A later idle_prompt must not take the open prompt away.
    event('Notification', SESSION, { notificationType: 'idle_prompt' })
    await h.follower.nudge()
    expect(h.task('a').status).toBe('waiting')
  })

  describe('"Installed, but no events received" (noEventsSince)', () => {
    const install = () => h.store.apply((d) => void (d.meta.hooks = { state: 'installed', at: T0 }))

    it('T12.04 is set while a followed session ran with no hook event, and cleared when it sends one', async () => {
      h = await createHarness()
      install()
      h.linked('a', {}, { cliSessionId: SESSION })
      h.say(SESSION, 'work', T0 + 1000)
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
      h.say(SESSION, 'work', T0 - 5000)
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
