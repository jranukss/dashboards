import { describe, expect, it, vi } from 'vitest'
import { createNotifier } from './notify.ts'
import type { NativeNotification, NotificationTarget } from './notify.ts'
import type { HelperPush } from './helper.ts'

type Push = Extract<HelperPush, { cmd: 'notify' }>

class FakeNotification implements NativeNotification {
  listeners = new Map<string, () => void>()
  shown = false
  options: { title: string; body: string }
  constructor(options: { title: string; body: string }) {
    this.options = options
  }
  on(event: 'click' | 'close', listener: () => void) {
    this.listeners.set(event, listener)
  }
  show() {
    this.shown = true
  }
}

function setup({ platform = 'darwin', windowExists = false, enabled = true }: { platform?: NodeJS.Platform; windowExists?: boolean; enabled?: boolean } = {}) {
  const made: FakeNotification[] = []
  const opened: NotificationTarget[] = []
  const state = { windowExists }
  const notifier = createNotifier({
    platform,
    create: (options) => {
      const n = new FakeNotification(options)
      made.push(n)
      return n
    },
    windowExists: () => state.windowExists,
    open: (target) => void opened.push(target),
  })
  notifier.setEnabled(enabled)
  return { notifier, made, opened, state }
}

const waiting: Push = { cmd: 'notify', kind: 'waiting', sessionId: 's1', taskId: 't1', title: 'Write onboarding checklist', project: 'Playground', line: 'Run `ls`?', archived: false }
const finished: Push = { cmd: 'notify', kind: 'finished', sessionId: 's1', taskId: 't1', title: 'Write onboarding checklist', project: 'Playground', archived: false }

describe('T20.10 notifier', () => {
  it('darwin waiting copy C-NOTE-1 + C-NOTE-2, finished copy C-NOTE-3, General for no project, archived posts nothing (AC 1, AC 2)', () => {
    const { notifier, made } = setup()
    notifier.notify(waiting)
    expect(made).toHaveLength(1)
    expect(made[0]!.options).toEqual({ title: 'Claude needs an answer', body: 'Write onboarding checklist · Playground — Run `ls`?' })
    expect(made[0]!.shown).toBe(true)

    notifier.notify({ ...waiting, project: undefined, line: undefined })
    expect(made[1]!.options).toEqual({ title: 'Claude needs an answer', body: 'Write onboarding checklist · General' })

    notifier.notify(finished)
    expect(made[2]!.options).toEqual({ title: 'Claude finished · Write onboarding checklist · Playground', body: '' })
    notifier.notify({ ...finished, project: undefined })
    expect(made[3]!.options.title).toBe('Claude finished · Write onboarding checklist · General')

    notifier.notify({ ...waiting, archived: true })
    notifier.notify({ ...finished, archived: true })
    expect(made).toHaveLength(4)
  })

  it('one push posts one notification (once per request)', () => {
    const { notifier, made } = setup()
    notifier.notify(waiting)
    expect(made).toHaveLength(1)
  })

  it('click opens the session: a waiting prompt with the card focus, a finished turn on the session itself (AC 3)', () => {
    const { notifier, made, opened } = setup()
    notifier.notify(waiting)
    notifier.notify(finished)
    made[0]!.listeners.get('click')!()
    made[1]!.listeners.get('click')!()
    expect(opened).toEqual([{ sessionId: 's1', focus: 'card' }, { sessionId: 's1' }])
  })

  it('posts nothing while a window exists, and again once it is gone (AC 4)', () => {
    const { notifier, made, state } = setup({ windowExists: true })
    notifier.notify(waiting)
    notifier.notify(finished)
    expect(made).toHaveLength(0)
    state.windowExists = false
    notifier.notify(waiting)
    expect(made).toHaveLength(1)
  })

  it('respects the switch: off posts nothing, and turning it on later posts (AC 5)', () => {
    const { notifier, made } = setup({ enabled: false })
    notifier.notify(waiting)
    notifier.notify(finished)
    expect(made).toHaveLength(0)
    notifier.setEnabled(true)
    notifier.notify(waiting)
    expect(made).toHaveLength(1)
    notifier.setEnabled(false)
    notifier.notify(waiting)
    expect(made).toHaveLength(1)
  })

  it('win32 and linux never post, even with no window and the switch on (AC 6)', () => {
    for (const platform of ['win32', 'linux'] as const) {
      const create = vi.fn()
      const notifier = createNotifier({ platform, create, windowExists: () => false, open: () => undefined })
      notifier.setEnabled(true)
      notifier.notify(waiting)
      notifier.notify(finished)
      expect(create, platform).not.toHaveBeenCalled()
    }
  })
})
