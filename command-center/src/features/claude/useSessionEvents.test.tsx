import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cache } from '../../data/cache.ts'
import * as notifications from '../notifications.ts'
import { shown } from '../toasts/queue.ts'
import { toastStore } from '../toasts/useToast.ts'
import { useSessionEvents } from './useSessionEvents.ts'

type Message = Record<string, unknown>
let hear: ((message: Message) => void) | undefined
let tasks: Record<string, unknown>[]
let archived: string[]
let storeChanged: (() => void) | undefined
let sessions: Record<string, unknown>[]

const task = (id: string, title: string, projectId: string | undefined, status = 'waiting', kind = 'sdk') => ({ id, title, projectId, status, session: { kind } })

beforeEach(() => {
  toastStore.reset()
  archived = []
  sessions = []
  tasks = [task('t-login', 'Fix login copy', 'p-play'), task('t-readme', 'Tidy the README', 'p-play', 'review', 'desktop')]
  vi.spyOn(cache, 'onEvent').mockImplementation((listener) => {
    hear = listener
    return () => {}
  })
  vi.spyOn(cache, 'subscribe').mockImplementation((listener) => {
    storeChanged = listener
    return () => {}
  })
  vi.spyOn(cache, 'tasks').mockImplementation(() => tasks as never)
  vi.spyOn(cache, 'sessions').mockImplementation(() => sessions as never)
  vi.spyOn(cache, 'session').mockImplementation((id) => sessions.find((x) => x.id === id) as never)
  vi.spyOn(cache, 'task').mockImplementation((id) => tasks.find((t) => t.id === id) as never)
  vi.spyOn(cache, 'projects').mockImplementation(() => ({ active: ['p-play', 'p-acme'].filter((id) => !archived.includes(id)).map((id) => ({ id })), archived: [] }) as never)
  vi.spyOn(cache, 'project').mockImplementation((id) => ({ id, name: id === 'p-play' ? 'Playground' : 'Acme' }) as never)
  vi.spyOn(notifications, 'notifyQuestion').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

function mount() {
  return renderHook(
    () => {
      useSessionEvents()
      return { location: useLocation() }
    },
     { wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={['/general']}>{children}</MemoryRouter> })
}

it('T07.10 AC 1: a question shows one toast and one notification; the same event twice adds nothing', () => {
  mount()
  act(() => hear!({ kind: 'question', taskId: 't-login', askedAt: 5 }))
  expect(shown(toastStore.getState())?.text).toBe('Claude needs an answer in Playground')
  expect(notifications.notifyQuestion).toHaveBeenCalledWith({ taskId: 't-login', askedAt: 5, title: 'Fix login copy', project: 'Playground' }, expect.any(Function))
  const first = shown(toastStore.getState())
  act(() => hear!({ kind: 'question', taskId: 't-login', askedAt: 5 }))
  expect(shown(toastStore.getState())?.text).toBe(first?.text)
})

it('T07.10 AC 2: a second question merges into "Claude needs answers in 2 tasks" and Respond opens Home at Waiting for you', () => {
  const view = mount()
  act(() => hear!({ kind: 'question', taskId: 't-login', askedAt: 5 }))
  tasks.push(task('t-acme', 'Pick a provider', 'p-acme'))
  act(() => hear!({ kind: 'question', taskId: 't-acme', askedAt: 6 }))
  const merged = shown(toastStore.getState())!
  expect(merged.text).toBe('Claude needs answers in 2 tasks')
  expect(merged.tone).toBe('warning')
  act(() => merged.action!.run())
  expect(view.result.current.location.pathname).toBe('/')
  expect(view.result.current.location.hash).toBe('#waiting')
})

it('T07.10 the single question toast Respond opens the drawer at the reply box for a background run', () => {
  const view = mount()
  act(() => hear!({ kind: 'question', taskId: 't-login', askedAt: 5 }))
  act(() => shown(toastStore.getState())!.action!.run())
  expect(view.result.current.location.search).toBe('?task=t-login')
  expect(view.result.current.location.state).toMatchObject({ ccDrawerAt: 'reply' })
})

it('T07.10 the count follows the store: it shrinks as questions are answered and the toast clears at none', () => {
  mount()
  tasks.push(task('t-acme', 'Pick a provider', 'p-acme'))
  act(() => hear!({ kind: 'question', taskId: 't-acme', askedAt: 6 }))
  expect(shown(toastStore.getState())?.text).toBe('Claude needs answers in 2 tasks')
  tasks[0]!.status = 'progress'
  act(() => storeChanged!())
  expect(shown(toastStore.getState())?.text).toBe('Claude needs an answer in Acme')
  tasks[2]!.status = 'progress'
  act(() => storeChanged!())
  expect(shown(toastStore.getState())).toBeNull()
})

it('T07.10 AC 5: finished shows "Claude finished “‹task›”. It is ready for review." with Open, which opens the drawer', () => {
  const view = mount()
  act(() => hear!({ kind: 'finished', taskId: 't-readme', at: 9 }))
  const toast = shown(toastStore.getState())!
  expect(toast.text).toBe('Claude finished “Tidy the README”. It is ready for review.')
  expect(toast.action?.label).toBe('Open')
  act(() => toast.action!.run())
  expect(view.result.current.location.search).toBe('?task=t-readme')
})

it('T07.10 nothing for an archived project or an unknown task (negative)', () => {
  mount()
  archived = ['p-play']
  act(() => hear!({ kind: 'question', taskId: 't-login', askedAt: 5 }))
  act(() => hear!({ kind: 'finished', taskId: 't-readme', at: 9 }))
  act(() => hear!({ kind: 'question', taskId: 't-ghost', askedAt: 5 }))
  expect(shown(toastStore.getState())).toBeNull()
  expect(notifications.notifyQuestion).not.toHaveBeenCalled()
})

const appTask = () => ({ ...task('t-app', 'Fix the footer', 'p-play'), session: { kind: 'app', appSessionId: 's-9' } })

it('T16.03 the toast Respond for a session the app runs opens its page with focus on the card heading', () => {
  tasks.push(appTask())
  tasks[0]!.status = 'progress'
  const view = mount()
  act(() => hear!({ kind: 'question', taskId: 't-app', askedAt: 5 }))
  act(() => shown(toastStore.getState())!.action!.run())
  expect(view.result.current.location.pathname).toBe('/sessions/s-9')
  expect(view.result.current.location.state).toEqual({ focus: 'card' })
  // The notification's click does the same.
  act(() => (notifications.notifyQuestion as ReturnType<typeof vi.fn>).mock.calls[0]![1]())
  expect(view.result.current.location.pathname).toBe('/sessions/s-9')
})

it('T16.03 AC 9: no toast and no notification for the session page in the focused window; the same page in a window without focus still tells', () => {
  tasks.push(appTask())
  window.history.pushState({}, '', '/sessions/s-9')
  const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  try {
    mount()
    act(() => hear!({ kind: 'question', taskId: 't-app', askedAt: 5 }))
    act(() => hear!({ kind: 'finished', taskId: 't-app', at: 6 }))
    expect(shown(toastStore.getState())).toBeNull()
    expect(notifications.notifyQuestion).not.toHaveBeenCalled()

    focus.mockReturnValue(false)
    act(() => hear!({ kind: 'question', taskId: 't-app', askedAt: 7 }))
    expect(shown(toastStore.getState())?.text).toContain('Claude needs')
    expect(notifications.notifyQuestion).toHaveBeenCalledTimes(1)
  } finally {
    window.history.pushState({}, '', '/')
  }
})

it('T16.03 a request in another session still tells while Juan reads a session page (negative)', () => {
  tasks.push(appTask())
  window.history.pushState({}, '', '/sessions/s-other')
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  try {
    mount()
    act(() => hear!({ kind: 'question', taskId: 't-app', askedAt: 5 }))
    expect(shown(toastStore.getState())).not.toBeNull()
  } finally {
    window.history.pushState({}, '', '/')
  }
})

const session = (id: string, title: string, owner: object, extra: object = {}) => ({ id, title, owner, state: 'waiting', asking: 'permission', question: 'Run `npm test`?', updatedAt: 1, ...extra })
const heardSession = (id: string, owner: object, askedAt = 5) => hear!({ kind: 'question', sessionId: id, owner, askedAt })
const ownerPlay = { kind: 'project', projectId: 'p-play' }
/** The default task already waits; these tests start from only the sessions waiting. */
const nothingElseWaits = () => void (tasks[0]!.status = 'progress')

it('T16.23 AC 1: a project session question raises C-TOAST-2 and notifies with the C-NOTE-2 body parts', () => {
  nothingElseWaits()
  sessions.push(session('s-1', 'Tidy the footer', ownerPlay))
  mount()
  act(() => heardSession('s-1', ownerPlay))
  const toast = shown(toastStore.getState())!
  expect(toast.text).toBe('Claude needs an answer in Playground · Tidy the footer')
  expect(toast.tone).toBe('warning')
  expect(notifications.notifyQuestion).toHaveBeenCalledWith({ sessionId: 's-1', askedAt: 5, title: 'Tidy the footer', project: 'Playground', line: 'Run `npm test`?' }, expect.any(Function))
})

it('T16.23 AC 2: a general conversation raises C-TOAST-3 and the notification has no project (General)', () => {
  nothingElseWaits()
  const owner = { kind: 'general' }
  sessions.push(session('s-2', 'Plan the week', owner, { asking: 'question', question: 'Which day?' }))
  mount()
  act(() => heardSession('s-2', owner))
  expect(shown(toastStore.getState())?.text).toBe('Claude needs an answer in “Plan the week”')
  expect(notifications.notifyQuestion).toHaveBeenCalledWith({ sessionId: 's-2', askedAt: 5, title: 'Plan the week', line: 'Which day?' }, expect.any(Function))
})

it('T16.23 AC 3: Respond on the toast opens /sessions/:id with focus card', () => {
  nothingElseWaits()
  sessions.push(session('s-1', 'Tidy the footer', ownerPlay))
  const view = mount()
  act(() => heardSession('s-1', ownerPlay))
  act(() => shown(toastStore.getState())!.action!.run())
  expect(view.result.current.location.pathname).toBe('/sessions/s-1')
  expect(view.result.current.location.state).toEqual({ focus: 'card' })
})

it('T16.23 AC 3: a click on the notification opens the session page on its card too', () => {
  nothingElseWaits()
  sessions.push(session('s-1', 'Tidy the footer', ownerPlay))
  const view = mount()
  act(() => heardSession('s-1', ownerPlay))
  act(() => (notifications.notifyQuestion as ReturnType<typeof vi.fn>).mock.calls[0]![1]())
  expect(view.result.current.location.pathname).toBe('/sessions/s-1')
  expect(view.result.current.location.state).toEqual({ focus: 'card' })
})

it('T16.23 AC 4: a task and a session merge into "in 2 places" and Respond goes to Home at Waiting for you', () => {
  sessions.push(session('s-1', 'Tidy the footer', ownerPlay))
  const view = mount()
  act(() => hear!({ kind: 'question', taskId: 't-login', askedAt: 4 }))
  act(() => heardSession('s-1', ownerPlay, 5))
  const merged = shown(toastStore.getState())!
  expect(merged.text).toBe('Claude needs answers in 2 places')
  act(() => merged.action!.run())
  expect(view.result.current.location.pathname).toBe('/')
  expect(view.result.current.location.hash).toBe('#waiting')
})

it('T16.23 two sessions without a task say places, and the count follows the store as one is answered', () => {
  nothingElseWaits()
  sessions.push(session('s-1', 'Tidy the footer', ownerPlay), session('s-2', 'Plan the week', { kind: 'general' }))
  mount()
  act(() => heardSession('s-1', ownerPlay, 5))
  act(() => heardSession('s-2', { kind: 'general' }, 6))
  expect(shown(toastStore.getState())?.text).toBe('Claude needs answers in 2 places')
  sessions[0]!.state = 'working'
  act(() => storeChanged!())
  expect(shown(toastStore.getState())?.text).toBe('Claude needs an answer in “Plan the week”')
})

it('T16.23 AC 5: nothing while Juan looks at that session in the focused window; another window still tells (negative)', () => {
  nothingElseWaits()
  sessions.push(session('s-1', 'Tidy the footer', ownerPlay))
  window.history.pushState({}, '', '/sessions/s-1')
  const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  try {
    mount()
    act(() => heardSession('s-1', ownerPlay))
    expect(shown(toastStore.getState())).toBeNull()
    expect(notifications.notifyQuestion).not.toHaveBeenCalled()
    focus.mockReturnValue(false)
    act(() => heardSession('s-1', ownerPlay, 6))
    expect(shown(toastStore.getState())).not.toBeNull()
  } finally {
    window.history.pushState({}, '', '/')
  }
})

it('T16.23 AC 6: nothing for a session of an archived project or of an unknown session (negative)', () => {
  nothingElseWaits()
  sessions.push(session('s-1', 'Tidy the footer', ownerPlay))
  archived = ['p-play']
  mount()
  act(() => heardSession('s-1', ownerPlay))
  act(() => heardSession('s-ghost', ownerPlay))
  expect(shown(toastStore.getState())).toBeNull()
  expect(notifications.notifyQuestion).not.toHaveBeenCalled()
})

it('T16.23 a session finishing raises no toast (negative: C-TOAST-5 names a task)', () => {
  sessions.push(session('s-1', 'Tidy the footer', ownerPlay, { state: 'idle' }))
  mount()
  act(() => hear!({ kind: 'finished', sessionId: 's-1', owner: ownerPlay, at: 9 }))
  expect(shown(toastStore.getState())).toBeNull()
})
