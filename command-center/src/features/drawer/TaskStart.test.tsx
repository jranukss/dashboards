import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ClaudeSession, Task } from '../../../shared/model.ts'
import { cache } from '../../data/cache.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { HELPER_UNREACHABLE } from '../session/chatText.ts'
import { resetStartState } from '../claude/startClaude.ts'
import { toastStore } from '../toasts/useToast.ts'
import { DesktopStillRunning, LaunchBanner, LiveBanner, NoConversation, RunFailure } from './TaskStart.tsx'

const api = vi.hoisted(() => ({ retryInClaude: vi.fn(), stopRun: vi.fn(), openSession: vi.fn() }))
vi.mock('../../data/api.ts', async (original) => ({ ...(await original<typeof import('../../data/api.ts')>()), ...api }))
const sessions = vi.hoisted(() => ({ createSession: vi.fn(), interruptSession: vi.fn() }))
vi.mock('../../data/sessions.ts', async (original) => ({ ...(await original<typeof import('../../data/sessions.ts')>()), ...sessions }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('react-router', async (original) => ({ ...(await original<typeof import('react-router')>()), useNavigate: () => navigate }))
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
  vi.spyOn(cache, 'task').mockReturnValue(task())
  vi.spyOn(cache, 'project').mockReturnValue(undefined)
  vi.spyOn(cache, 'settleSession').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.useRealTimers()
  canSave.value = true
  resetStartState()
  sessions.createSession.mockReset()
  sessions.interruptSession.mockReset()
  navigate.mockReset()
  vi.restoreAllMocks()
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
  // Start in Claude says C-CHAT-15 (T16.04); Try again, a desktop launch's, keeps the saving reason.
  const start = screen.getByRole('button', { name: 'Start in Claude' })
  expect(start).toHaveAttribute('aria-disabled', 'true')
  expect(start).toHaveAttribute('title', HELPER_UNREACHABLE)
  expect(start).toHaveAccessibleDescription(HELPER_UNREACHABLE)
  fireEvent.click(start)
  const retry = screen.getByRole('button', { name: 'Try again' })
  expect(retry).toHaveAttribute('aria-disabled', 'true')
  fireEvent.click(retry)
  expect(sessions.createSession).not.toHaveBeenCalled()
  expect(api.retryInClaude).not.toHaveBeenCalled()

  // The server is back: both work again, with no reload and no stale reason.
  canSave.value = true
  sessions.createSession.mockResolvedValue({ ok: false, error: 'x' })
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
  expect(sessions.createSession).toHaveBeenCalledTimes(1)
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

const FOLDER_GONE = "Acme Portal's folder isn't on this machine any more"
const made = (): ClaudeSession => ({ id: 's-1', claudeSessionId: 'c-1', owner: { kind: 'task', taskId: 't1' }, cwd: 'C:/p', title: 'Add divide', view: 'chat', permissionMode: 'acceptEdits', state: 'working', createdAt: 1, updatedAt: 1, rev: 1 })

test('T07.07 a start failure is announced once: the line under the banner with Change folder, no toast (AC 7)', async () => {
  vi.useRealTimers()
  sessions.createSession.mockResolvedValueOnce({ ok: false, status: 400, error: `Couldn't start Claude: ${FOLDER_GONE}`, reason: FOLDER_GONE })
  render(<NoConversation task={task()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Start in Claude' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(`Couldn't start Claude: ${FOLDER_GONE}`)
  expect(screen.getAllByText(/folder isn't on this machine any more/)).toHaveLength(1)
  expect(screen.queryAllByRole('status')).toHaveLength(0)
  expect(toastStore.getState().current).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Change folder' }))
  expect(navigate).toHaveBeenCalledWith('/projects/p/context')
  expect(navigate).toHaveBeenCalledTimes(1)

  sessions.createSession.mockResolvedValueOnce({ ok: true, sessionId: 's-1', session: made() })
  fireEvent.click(screen.getByRole('button', { name: 'Start in Claude' }))
  await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/sessions/s-1', { state: { focus: 'composer' } }))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('T16.04 one click starts the whole task as the first message in the project mode, and a second press while it runs does nothing (AC 1, AC 8)', async () => {
  vi.useRealTimers()
  let finish: (reply: unknown) => void = () => undefined
  sessions.createSession.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  vi.spyOn(cache, 'task').mockReturnValue(task({ details: 'Cover zero.' }))
  render(<NoConversation task={task({ details: 'Cover zero.' })} />)
  const start = screen.getByRole('button', { name: 'Start in Claude' })
  fireEvent.click(start)
  fireEvent.click(start)
  fireEvent.click(start)
  expect(sessions.createSession).toHaveBeenCalledTimes(1)
  expect(sessions.createSession).toHaveBeenCalledWith({ owner: { kind: 'task', taskId: 't1' }, prompt: 'Add divide\n\nCover zero.', permissionMode: 'acceptEdits', view: 'chat' })
  finish({ ok: true, sessionId: 's-1', session: made() })
  await vi.waitFor(() => expect(navigate).toHaveBeenCalledTimes(1))
  expect(cache.settleSession).toHaveBeenCalledWith(made())
})

test('T16.04 a project that allows Auto starts its one-click sessions in Auto', async () => {
  vi.useRealTimers()
  vi.spyOn(cache, 'project').mockReturnValue({ id: 'p', name: 'P', color: 'cobalt', folder: 'C:/p', allowCommands: true, createdAt: 1, rev: 1 })
  sessions.createSession.mockResolvedValue({ ok: true, sessionId: 's-1', session: made() })
  render(<NoConversation task={task()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Start in Claude' }))
  await vi.waitFor(() => expect(sessions.createSession).toHaveBeenCalledWith(expect.objectContaining({ permissionMode: 'auto' })))
})

test('T16.04 a start that fails with no drawer open is one toast with Change folder', async () => {
  vi.useRealTimers()
  const { startClaude } = await import('../claude/startClaude.ts')
  sessions.createSession.mockResolvedValue({ ok: false, status: 400, error: `Couldn't start Claude: ${FOLDER_GONE}`, reason: FOLDER_GONE })
  expect(await startClaude('t1', { navigate })).toBe(false)
  const shown = toastStore.getState().current!
  expect(shown.text).toBe(`Couldn't start Claude: ${FOLDER_GONE}`)
  expect(shown.action?.label).toBe('Change folder')
  void shown.action!.run()
  expect(navigate).toHaveBeenCalledWith('/projects/p/context')
})

test('T16.04 a missing Claude Code reads as C-START-20, without the path, on one toast with Settings (CR16.04-02)', async () => {
  vi.useRealTimers()
  const { startClaude, CLI_MISSING } = await import('../claude/startClaude.ts')
  const path = 'Claude Code was not found at C:/nope/claude'
  sessions.createSession.mockResolvedValue({ ok: false, status: 422, error: `Couldn't start Claude: ${path}`, reason: path })
  expect(await startClaude('t1', { navigate })).toBe(false)
  const shown = toastStore.getState().current!
  expect(shown.text).toBe(`Couldn't start Claude: ${CLI_MISSING}`)
  expect(shown.text).not.toContain('C:/nope')
  expect(shown.action?.label).toBe('Settings')
  void shown.action!.run()
  expect(navigate).toHaveBeenCalledWith('/settings#machine')
})

test('T16.04 a session the app runs has Open conversation in the working banner, which opens its page (AC 1)', () => {
  const app = task({ status: 'progress', session: { kind: 'app', folder: 'C:/p', prompt: 'p', startedAt: NOW - 5 * 60_000, appSessionId: 's-1' } })
  render(<LiveBanner task={app} readOnly={false} />)
  expect(screen.getByRole('region', { name: 'Claude is working' })).toHaveTextContent('Claude is working, started 5 min ago.')
  expect(screen.queryByRole('button', { name: /Open in Claude|Open a copy/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Open conversation' }))
  expect(navigate).toHaveBeenCalledWith('/sessions/s-1')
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

test('T18.01 AC 4: Stop on a session the app runs interrupts it, and the server moves the task; a v1 run is ended instead', async () => {
  sessions.interruptSession.mockResolvedValue({ ok: true, interrupted: true })
  api.stopRun.mockResolvedValue({ ok: true, cut: false })
  const app = task({ status: 'progress', session: { kind: 'app', folder: 'C:/p', prompt: 'p', startedAt: NOW - 5 * 60_000, appSessionId: 's-7' } })
  const { rerender } = render(<LiveBanner task={app} readOnly={false} />)
  expect(screen.getByRole('region', { name: 'Claude is working' })).toHaveTextContent('Claude is working, started 5 min ago.')
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Stop' })))
  expect(sessions.interruptSession).toHaveBeenCalledWith('s-7')
  expect(api.stopRun).not.toHaveBeenCalled()
  rerender(<LiveBanner task={working('background')} readOnly={false} />)
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Stop' })))
  expect(api.stopRun).toHaveBeenCalledWith('t1')
  expect(sessions.interruptSession).toHaveBeenCalledTimes(1)
})

test('T18.01 a Stop the server refuses is a warning toast and leaves the banner (negative)', async () => {
  sessions.interruptSession.mockResolvedValue({ ok: false, status: 404, error: 'That session is not here any more.' })
  render(<LiveBanner task={task({ status: 'progress', session: { kind: 'app', folder: 'C:/p', prompt: 'p', startedAt: NOW, appSessionId: 's-7' } })} readOnly={false} />)
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Stop' })))
  expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: 'That session is not here any more.' })
  expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled()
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
