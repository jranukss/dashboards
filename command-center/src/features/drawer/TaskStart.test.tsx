import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Task } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { resetStartState } from '../claude/startClaude.ts'
import { toastStore } from '../toasts/useToast.ts'
import { DesktopStillRunning, LaunchBanner, LiveBanner, NoConversation, RunFailure } from './TaskStart.tsx'

const api = vi.hoisted(() => ({ startInClaude: vi.fn(), retryInClaude: vi.fn(), stopRun: vi.fn(), openSession: vi.fn() }))
vi.mock('../../data/api.ts', async (original) => ({ ...(await original<typeof import('../../data/api.ts')>()), ...api }))
const canSave = vi.hoisted(() => ({ value: true }))
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave.value }))

const NOW = new Date('2026-11-08T12:00:00').getTime()
const task = (over: Partial<Task> = {}): Task => ({
  id: 't1', projectId: 'p', title: 'Add divide', details: '', status: 'pending', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1, ...over,
})
const launching = (ago: number) => task({ id: 't2', status: 'progress', session: { kind: 'desktop', folder: 'C:\\p', prompt: 'Add divide', startedAt: NOW - ago, launch: { at: NOW - ago } } })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(NOW)
  toastStore.reset()
})
afterEach(() => {
  vi.useRealTimers()
  canSave.value = true
  resetStartState()
  api.startInClaude.mockReset()
  api.retryInClaude.mockReset()
  api.stopRun.mockReset()
  api.openSession.mockReset()
})

test('T07.04 saving controls are disabled with the reason while the server is unreachable', () => {
  canSave.value = false
  const { rerender } = render(
    <>
      <NoConversation task={task()} />
      <LaunchBanner task={launching(3 * 60_000)} />
    </>,
  )
  for (const name of ['Start in Claude', 'Try again']) {
    const button = screen.getByRole('button', { name })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(button).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    fireEvent.click(button)
  }
  expect(api.startInClaude).not.toHaveBeenCalled()
  expect(api.retryInClaude).not.toHaveBeenCalled()

  // The server is back: both work again, with no reload and no stale reason.
  canSave.value = true
  api.startInClaude.mockResolvedValue({ ok: true, cut: false })
  api.retryInClaude.mockResolvedValue({ ok: true, cut: false })
  rerender(
    <>
      <NoConversation task={task()} />
      <LaunchBanner task={launching(3 * 60_000)} />
    </>,
  )
  for (const name of ['Start in Claude', 'Try again']) {
    expect(screen.getByRole('button', { name })).toBeEnabled()
    expect(screen.getByRole('button', { name })).not.toHaveAttribute('title')
  }
  fireEvent.click(screen.getByRole('button', { name: 'Start in Claude' }))
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(api.startInClaude).toHaveBeenCalledWith('t1', {})
  expect(api.retryInClaude).toHaveBeenCalledWith('t2')
})

test('T07.04 the launch banner says what to do for 2 minutes, then offers Try again, and never gives the task back to Pending', async () => {
  render(<LaunchBanner task={launching(110_000)} />)
  expect(screen.getByText('Opened in Claude desktop · confirm the folder and press send')).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()

  await act(() => vi.advanceTimersByTimeAsync(11_000))
  expect(screen.getByText('Opened in Claude desktop 2 min ago.')).toBeInTheDocument()
  expect(screen.getByText(/Not started yet\? Press send in Claude desktop, or try again\./)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()

  await act(() => vi.advanceTimersByTimeAsync(60 * 60_000))
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Start in Claude' })).toBeNull()
})

test('T07.07 a start failure is announced once: the line under the banner, no toast', async () => {
  vi.useRealTimers()
  api.startInClaude.mockResolvedValueOnce({ ok: false, error: "Couldn't start Claude: Acme Portal's folder isn't on this machine any more", reason: "Acme Portal's folder isn't on this machine any more" })
  render(<NoConversation task={task()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Start in Claude' }))
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't start Claude: Acme Portal's folder isn't on this machine any more")
  expect(screen.getAllByText(/folder isn't on this machine any more/)).toHaveLength(1)
  expect(screen.queryAllByRole('status')).toHaveLength(0)
  expect(toastStore.getState().current).toBeNull()

  api.startInClaude.mockResolvedValueOnce({ ok: true, cut: true })
  fireEvent.click(screen.getByRole('button', { name: 'Start in Claude' }))
  await vi.waitFor(() => expect(toastStore.getState().current?.text).toBe('Opening Claude desktop with this task. Press send there. Cut to fit Claude desktop. The full details stay on the task.'))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('T20.02 a session the helper restart stopped shows C-HLP-11 in the drawer, as the card does (AC 2e); a session stopped by archive keeps its text', () => {
  const appTask = (by: 'helper-restart' | 'helper-stop' | 'archive') => task({ status: 'waiting', session: { kind: 'app', folder: 'C:/p', prompt: 'p', startedAt: 1, appSessionId: 's-1', stopped: { by, at: 2 } } })
  const { rerender } = render(<LiveBanner task={appTask('helper-restart')} readOnly={false} />)
  expect(screen.getByRole('status')).toHaveTextContent('Stopped because the background helper restarted. Respond to continue.')
  rerender(<LiveBanner task={appTask('helper-stop')} readOnly={false} />)
  expect(screen.getByRole('status')).toHaveTextContent('Stopped when the background helper was stopped. Respond to continue.')
  rerender(<LiveBanner task={appTask('archive')} readOnly />)
  expect(screen.getByRole('status')).toHaveTextContent('Stopped when the project was archived. The conversation is kept.')
  // A task whose session is not stopped says nothing (negative).
  rerender(<LiveBanner task={task({ status: 'review', session: { kind: 'app', folder: 'C:/p', prompt: 'p', startedAt: 1, appSessionId: 's-1' } })} readOnly={false} />)
  expect(screen.queryByRole('status')).toBeNull()
})

test('T07.09 a run that archiving or deleting stopped says so: kept while read-only, Respond to continue once live again', () => {
  const stopped = (by: 'archive' | 'delete') => task({ status: 'waiting', session: { kind: 'background', folder: 'C:/p', prompt: 'p', startedAt: 1, stopped: { by, at: 2 } } })
  const { rerender } = render(<LiveBanner task={stopped('archive')} readOnly />)
  expect(screen.getByRole('status')).toHaveTextContent('Stopped when the project was archived. The conversation is kept.')
  rerender(<LiveBanner task={stopped('archive')} readOnly={false} />)
  expect(screen.getByRole('status')).toHaveTextContent('Stopped when the project was archived. Respond to continue.')
  rerender(<LiveBanner task={stopped('delete')} readOnly={false} />)
  expect(screen.getByRole('status')).toHaveTextContent('Stopped when the project was deleted. Respond to continue.')
})

test('T07.09 an archived project shows "Still running in the Claude desktop app." for a desktop conversation that is running, and only then', () => {
  const desktop = (over: Partial<Task> = {}) => task({ status: 'progress', session: { kind: 'desktop', folder: 'C:/p', prompt: 'p', startedAt: 1, cliSessionId: 'c' }, ...over })
  const { container, rerender } = render(<DesktopStillRunning task={desktop()} readOnly />)
  expect(screen.getByRole('status')).toHaveTextContent('Still running in the Claude desktop app.')
  rerender(<DesktopStillRunning task={desktop()} readOnly={false} />)
  expect(container).toBeEmptyDOMElement()
  rerender(<DesktopStillRunning task={desktop({ status: 'review' })} readOnly />)
  expect(container).toBeEmptyDOMElement()
  rerender(<DesktopStillRunning task={task({ status: 'progress', session: { kind: 'background', folder: 'C:/p', prompt: 'p', startedAt: 1, pid: 3 } })} readOnly />)
  expect(container).toBeEmptyDOMElement()
})

const working = (kind: 'desktop' | 'background', over: Partial<Task> = {}) =>
  task({ status: 'progress', session: { kind, folder: 'C:/p', prompt: 'p', startedAt: NOW - 5 * 60_000, cliSessionId: 'c', ...(kind === 'background' && { pid: 7 }) }, ...over })

test('T07.07 the working banner says what Claude is doing and since when, where it runs, with Open in Claude (AC 1)', () => {
  const { rerender } = render(<LiveBanner task={working('desktop')} readOnly={false} />)
  expect(screen.getByRole('region', { name: 'Claude is working' })).toHaveTextContent('Claude is working, started 5 min ago in the Claude desktop app.')
  expect(screen.getByRole('button', { name: 'Open in Claude' })).toBeEnabled()
  expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  rerender(<LiveBanner task={working('background')} readOnly={false} />)
  expect(screen.getByRole('region', { name: 'Background run' })).toHaveTextContent('started 5 min ago in the background.')
  expect(screen.getByRole('button', { name: 'Open a copy in Claude' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled()
})

test('T07.07 saving controls are disabled with the reason while the server is unreachable (AC 6)', () => {
  canSave.value = false
  const { rerender } = render(<LiveBanner task={working('background')} readOnly={false} />)
  for (const name of ['Stop', 'Open a copy in Claude']) {
    const button = screen.getByRole('button', { name })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('title', CANNOT_SAVE_REASON)
    // Open a copy in Claude keeps its caption in the description too.
    expect(button).toHaveAccessibleDescription(expect.stringContaining(CANNOT_SAVE_REASON))
    fireEvent.click(button)
  }
  expect(api.stopRun).not.toHaveBeenCalled()
  expect(api.openSession).not.toHaveBeenCalled()
  canSave.value = true
  rerender(<LiveBanner task={working('background')} readOnly={false} />)
  expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Stop' })).not.toHaveAttribute('title')
})

test('T07.07 nothing shows for a run that is not working: stopped, failed, finished, or an archived project', () => {
  const none = (t: Task, readOnly = false) => {
    const { container, unmount } = render(<LiveBanner task={t} readOnly={readOnly} />)
    const empty = container.querySelector('section') === null
    unmount()
    return empty
  }
  expect(none(working('background', { status: 'review' }))).toBe(true)
  expect(none(working('background'), true)).toBe(true)
  expect(none(working('background', { session: { kind: 'background', folder: 'C:/p', prompt: 'p', startedAt: 1, cliSessionId: 'c', launch: { at: 1 } } }))).toBe(true)
  const failed = working('background')
  failed.session = { ...failed.session!, pid: undefined, failed: { at: 1, reason: 'x', exitCode: 1 } }
  expect(none(failed)).toBe(true)
})

test('T13.08 RunFailure reads "Claude stopped with an error" on a task moved to In review or Done (AC 1)', () => {
  const failedTask = (status: Task['status']) => task({ status, session: { kind: 'background', folder: 'C:/p', prompt: 'p', startedAt: 1, cliSessionId: 'c', failed: { at: 2, reason: 'The stub was asked to fail.', exitCode: 1 } } })
  const { rerender } = render(<RunFailure task={failedTask('review')} />)
  for (const status of ['review', 'progress', 'done'] as const) {
    rerender(<RunFailure task={failedTask(status)} />)
    expect(screen.getByRole('alert').textContent).toBe('Claude stopped with an error: The stub was asked to fail.')
  }
})

test('T13.08 RunFailure keeps the Waiting and Pending wording (AC 2)', () => {
  const failedTask = (status: Task['status']) => task({ status, session: { kind: 'background', folder: 'C:/p', prompt: 'p', startedAt: 1, cliSessionId: 'c', failed: { at: 2, reason: 'It broke.', exitCode: 1 } } })
  const { rerender } = render(<RunFailure task={failedTask('waiting')} />)
  expect(screen.getByRole('alert').textContent).toBe('Claude stopped with an error: It broke. Respond to continue.')
  rerender(<RunFailure task={failedTask('pending')} />)
  expect(screen.getByRole('alert').textContent).toBe("Couldn't start Claude: It broke.")
})

test('T07.07 a run that failed on its own reads as a start failure when it did nothing, and as a stop with an error when it had worked (AC 7)', () => {
  const failedTask = (status: Task['status']) => task({ status, session: { kind: 'background', folder: 'C:/p', prompt: 'p', startedAt: 1, cliSessionId: 'c', failed: { at: 2, reason: 'The stub was asked to fail (#scenario:error).', exitCode: 1 } } })
  const { rerender } = render(<RunFailure task={failedTask('pending')} />)
  expect(screen.getByRole('alert')).toHaveTextContent("Couldn't start Claude: The stub was asked to fail (#scenario:error).")
  rerender(<RunFailure task={failedTask('waiting')} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Claude stopped with an error: The stub was asked to fail (#scenario:error). Respond to continue.')
  rerender(<RunFailure task={task()} />)
  expect(screen.queryByRole('alert')).toBeNull()
})
