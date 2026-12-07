import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Two tabs are two copies of the module sharing one fake BroadcastChannel bus.
class FakeChannel {
  static all = new Set<FakeChannel>()
  onmessage: ((e: MessageEvent) => void) | null = null
  constructor() {
    FakeChannel.all.add(this)
  }
  postMessage(data: unknown) {
    FakeChannel.all.forEach((c) => c !== this && c.onmessage?.({ data } as MessageEvent))
  }
}

const shown: { title: string; body?: string; tag?: string; onclick?: () => void; close: () => void }[] = []
class FakeNotification {
  static permission = 'granted'
  static requestPermission = vi.fn(async () => FakeNotification.permission)
  title: string
  onclick?: () => void
  close = vi.fn()
  constructor(title: string, options: { body?: string; tag?: string }) {
    this.title = title
    Object.assign(this, options)
    shown.push(this as never)
  }
}

// The stored Notifications switch (`settings.notifications`), read through the cache.
let stored: 'on' | 'off' | undefined
vi.mock('../data/cache.ts', () => ({ cache: { fields: () => ({ settings: { assistantModel: 'opus', theme: 'system', notifications: stored } }) } }))

const tab = async () => {
  vi.resetModules()
  return import('./notifications.ts')
}
const notice = { taskId: 't-login', askedAt: 5, title: 'Fix login copy', project: 'Playground' }

beforeEach(() => {
  vi.useFakeTimers()
  FakeChannel.all.clear()
  shown.length = 0
  FakeNotification.permission = 'granted'
  stored = 'on'
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.stubGlobal('Notification', FakeNotification)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('T07.10 AC 1: one notification with the task and project, shown once however often the event repeats', async () => {
  const one = await tab()
  one.notifyQuestion(notice, () => {})
  one.notifyQuestion(notice, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  one.notifyQuestion(notice, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  expect(shown).toHaveLength(1)
  expect(shown[0]).toMatchObject({ title: 'Claude needs an answer', body: 'Fix login copy · Playground', tag: 't-login|5' })
})

it('T07.10 a general task has the title alone as the body', async () => {
  const one = await tab()
  one.notifyQuestion({ taskId: 't-kevin', askedAt: 1, title: 'Give Kevin feedback' }, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  expect(shown[0]?.body).toBe('Give Kevin feedback')
})

it('T07.10 AC 3: two tabs hearing the same question show one notification', async () => {
  const a = await tab()
  a.listenForClaims()
  const b = await tab()
  b.listenForClaims()
  a.notifyQuestion(notice, () => {})
  b.notifyQuestion(notice, () => {})
  await vi.advanceTimersByTimeAsync(a.CLAIM_WINDOW_MS + 10)
  expect(shown).toHaveLength(1)
})

it('T07.10 a tab that heard the question after the other already claimed it still shows one in total', async () => {
  const a = await tab()
  a.listenForClaims()
  const b = await tab()
  b.listenForClaims()
  a.notifyQuestion(notice, () => {})
  await vi.advanceTimersByTimeAsync(100)
  b.notifyQuestion(notice, () => {})
  await vi.advanceTimersByTimeAsync(a.CLAIM_WINDOW_MS + 10)
  expect(shown).toHaveLength(1)
})

it('T07.10 a different askedAt is a new notification', async () => {
  const one = await tab()
  one.notifyQuestion(notice, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  one.notifyQuestion({ ...notice, askedAt: 6 }, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  expect(shown).toHaveLength(2)
})

it('T07.10 clicking the notification focuses the window, closes it and runs Respond', async () => {
  const one = await tab()
  const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
  const respond = vi.fn()
  one.notifyQuestion(notice, respond)
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  shown[0]!.onclick!()
  expect(focus).toHaveBeenCalled()
  expect(shown[0]!.close).toHaveBeenCalled()
  expect(respond).toHaveBeenCalledOnce()
})

it('T14.05 in the app, clicking the notification also asks main to restore the window (AC 4); a refused call changes nothing', async () => {
  const one = await tab()
  vi.spyOn(window, 'focus').mockImplementation(() => {})
  const focusWindow = vi.fn(() => Promise.reject(new Error('refused')))
  ;(window as unknown as { cc?: unknown }).cc = { focusWindow }
  try {
    const respond = vi.fn()
    one.notifyQuestion(notice, respond)
    await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
    shown[0]!.onclick!()
    expect(focusWindow).toHaveBeenCalledOnce()
    expect(respond).toHaveBeenCalledOnce()
  } finally {
    delete (window as unknown as { cc?: unknown }).cc
  }
})

it('T07.10 AC 4: without the permission nothing shows and the browser is never asked (negative)', async () => {
  FakeNotification.permission = 'default'
  const one = await tab()
  one.notifyQuestion(notice, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  expect(shown).toHaveLength(0)
  expect(FakeNotification.requestPermission).not.toHaveBeenCalled()
  expect(one.permission()).toBe('default')
})

it('T07.10 requestPermission asks the browser; watchPermission reports a change on window focus', async () => {
  FakeNotification.permission = 'default'
  const one = await tab()
  const listener = vi.fn()
  const stop = one.watchPermission(listener)
  window.dispatchEvent(new Event('focus'))
  expect(listener).not.toHaveBeenCalled()
  FakeNotification.permission = 'granted'
  window.dispatchEvent(new Event('focus'))
  expect(listener).toHaveBeenCalledExactlyOnceWith('granted')
  stop()
  FakeNotification.permission = 'denied'
  window.dispatchEvent(new Event('focus'))
  expect(listener).toHaveBeenCalledOnce()
  await expect(one.requestPermission()).resolves.toBe('denied')
  expect(FakeNotification.requestPermission).toHaveBeenCalledOnce()
})

it('T16.23 session keys follow the once-per-request claim across tabs, with the C-NOTE-2 body', async () => {
  const a = await tab()
  a.listenForClaims()
  const b = await tab()
  b.listenForClaims()
  const ask = { sessionId: 's-1', askedAt: 5, title: 'Tidy the footer', project: 'Playground', line: 'Run `npm test`?' }
  a.notifyQuestion(ask, () => {})
  b.notifyQuestion(ask, () => {})
  await vi.advanceTimersByTimeAsync(a.CLAIM_WINDOW_MS + 10)
  expect(shown).toHaveLength(1)
  expect(shown[0]).toMatchObject({ title: 'Claude needs an answer', body: 'Tidy the footer · Playground — Run `npm test`?', tag: 'session:s-1|5' })
  // A later request of the same session is a new one; a task and a session with the same id never share a key.
  a.notifyQuestion({ ...ask, askedAt: 6 }, () => {})
  a.notifyQuestion({ taskId: 's-1', askedAt: 6, title: 'A task' }, () => {})
  await vi.advanceTimersByTimeAsync(a.CLAIM_WINDOW_MS + 10)
  expect(shown).toHaveLength(3)
})

it('T16.23 a general conversation names General in the body, and a click runs onClick after focusing the window', async () => {
  const one = await tab()
  const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
  const onClick = vi.fn()
  one.notifyQuestion({ sessionId: 's-2', askedAt: 1, title: 'Plan the week', line: 'Which day?' }, onClick)
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  expect(shown[0]?.body).toBe('Plan the week · General — Which day?')
  shown[0]!.onclick!()
  expect(focus).toHaveBeenCalled()
  expect(onClick).toHaveBeenCalled()
})

it('T18.05 the switch Off raises nothing in a browser, although the permission is granted', async () => {
  stored = 'off'
  const one = await tab()
  one.notifyQuestion(notice, () => {})
  stored = undefined
  one.notifyQuestion({ ...notice, askedAt: 6 }, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  expect(shown).toEqual([])
})

it('T18.05 in a browser the switch On is not enough: the permission has to be granted too', async () => {
  FakeNotification.permission = 'default'
  const one = await tab()
  one.notifyQuestion(notice, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  expect(shown).toEqual([])
})

it('T18.05 in the app the switch decides, not the page permission (BUG-095)', async () => {
  vi.stubGlobal('cc', {})
  const one = await tab()
  // Electron grants the permission at first launch: with the switch Off (the default) nothing shows.
  stored = undefined
  one.notifyQuestion(notice, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  expect(shown).toEqual([])
  // On shows one, whatever the page permission says.
  stored = 'on'
  FakeNotification.permission = 'default'
  one.notifyQuestion({ ...notice, askedAt: 6 }, () => {})
  await vi.advanceTimersByTimeAsync(one.CLAIM_WINDOW_MS + 10)
  expect(shown).toHaveLength(1)
})
