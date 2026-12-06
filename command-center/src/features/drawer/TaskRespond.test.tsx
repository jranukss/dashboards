import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Task } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { ContinueInChat, WaitingBanner } from './TaskRespond.tsx'

const api = vi.hoisted(() => ({ resumeRun: vi.fn() }))
vi.mock('../../data/api.ts', async (original) => ({ ...(await original<typeof import('../../data/api.ts')>()), ...api }))
const openApp = vi.hoisted(() => vi.fn())
const openConversation = vi.hoisted(() => vi.fn())
vi.mock('../claude/useOpenAppSession.ts', () => ({ useOpenAppSession: () => openApp, useOpenConversation: () => openConversation }))
const canSave = vi.hoisted(() => ({ value: true }))
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave.value }))

const task = (kind: 'background' | 'app', over: Partial<NonNullable<Task['session']>> = {}): Task => ({
  id: 't1', projectId: 'p', title: 'Choose a retry policy', details: '', status: 'waiting', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1,
  session: { kind, folder: 'C:/p', prompt: 'x', startedAt: 1, cliSessionId: 'cli-1', question: 'Retry three times, or fail fast?', askedAt: Date.now() - 120_000, ...over },
})

beforeEach(() => toastStore.reset())
afterEach(() => {
  canSave.value = true
  api.resumeRun.mockReset()
  openApp.mockReset()
  openConversation.mockReset()
})

test('T07.06 saving controls are disabled with the reason while the server is unreachable', () => {
  canSave.value = false
  const both = () => (
    <>
      <WaitingBanner task={{ ...task('background'), id: 't0' }} readOnly={false} focusReply={false} />
      <WaitingBanner task={{ ...task('background'), id: 't2' }} readOnly={false} focusReply={false} />
      <ContinueInChat task={task('background', { question: undefined })} />
    </>
  )
  const { rerender } = render(both())
  for (const control of [...screen.getAllByRole('button', { name: 'Respond' }), screen.getByRole('button', { name: 'Open conversation' })]) {
    expect(control).toHaveAttribute('aria-disabled', 'true')
    expect(control).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(control).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    fireEvent.click(control)
  }
  expect(api.resumeRun).not.toHaveBeenCalled()

  // The server is back: all work again, with no reload.
  canSave.value = true
  rerender(both())
  for (const control of [...screen.getAllByRole('button', { name: 'Respond' }), screen.getByRole('button', { name: 'Open conversation' })]) expect(control).toBeEnabled()
})

test('T18.01 a v1 conversation that waits has Respond, which continues it in chat and opens its page, and no reply box', async () => {
  api.resumeRun.mockResolvedValue({ ok: true, sessionId: 's-t1' })
  const user = userEvent.setup()
  render(<WaitingBanner task={task('background')} readOnly={false} focusReply={false} />)
  expect(screen.getByText('Retry three times, or fail fast?')).toBeInTheDocument()
  expect(screen.queryByRole('textbox')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Respond' }))
  expect(api.resumeRun).toHaveBeenCalledWith('t1')
  await waitFor(() => expect(openApp).toHaveBeenCalledWith('s-t1'))
})

test('T18.01 Respond takes focus when the drawer was opened by Respond, and a refused continue stays on the drawer with the reason (negative)', async () => {
  api.resumeRun.mockResolvedValue({ ok: false, error: 'Claude is still working on this task.' })
  const user = userEvent.setup()
  render(<WaitingBanner task={task('background')} readOnly={false} focusReply />)
  const respond = screen.getByRole('button', { name: 'Respond' })
  await waitFor(() => expect(respond).toHaveFocus())
  await user.click(respond)
  await waitFor(() => expect(toastStore.getState().current?.text).toBe('Claude is still working on this task.'))
  expect(openApp).not.toHaveBeenCalled()
})

test('T18.01 Open conversation on an ended v1 run continues it in chat and opens the page', async () => {
  api.resumeRun.mockResolvedValue({ ok: true, sessionId: 's-t1' })
  const user = userEvent.setup()
  render(<ContinueInChat task={task('background', { question: undefined })} />)
  await user.click(screen.getByRole('button', { name: 'Open conversation' }))
  expect(api.resumeRun).toHaveBeenCalledWith('t1')
  await waitFor(() => expect(openConversation).toHaveBeenCalledWith('s-t1'))
})

test('T07.06 a v1 question shows the whole text, Respond and no reply box; a read-only board shows nothing', () => {
  const { container, rerender } = render(<WaitingBanner task={task('background')} readOnly={false} focusReply={false} />)
  expect(screen.getByText('Retry three times, or fail fast?')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Respond' })).toBeInTheDocument()
  expect(screen.queryByRole('textbox')).toBeNull()
  rerender(<WaitingBanner task={task('background')} readOnly focusReply={false} />)
  expect(container).toBeEmptyDOMElement()
})

test('T07.06 a stopped v1 run has Respond without a question; one whose process is alive has none (negative)', () => {
  const { container, rerender } = render(<WaitingBanner task={task('background', { question: undefined, stopped: { by: 'archive', at: 1 } })} readOnly={false} focusReply={false} />)
  expect(screen.getByRole('button', { name: 'Respond' })).toBeInTheDocument()
  expect(screen.queryByText(/Claude is asking/)).toBeNull()
  rerender(<WaitingBanner task={task('background', { pid: 123 })} readOnly={false} focusReply={false} />)
  expect(container).toBeEmptyDOMElement()
})

test('T16.03 a session the app runs has Respond, which opens its page and shows no reply box', async () => {
  const user = userEvent.setup()
  render(<WaitingBanner task={task('app', { appSessionId: 's-7' })} readOnly={false} focusReply={false} />)
  expect(screen.getByText('Retry three times, or fail fast?')).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: 'Your answer' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Respond' }))
  expect(openApp).toHaveBeenCalledWith('s-7')
})

test('T16.03 an app task without its session record, or one that is not waiting, shows no banner (negative)', () => {
  const { container, rerender } = render(<WaitingBanner task={task('app')} readOnly={false} focusReply={false} />)
  expect(container).toBeEmptyDOMElement()
  rerender(<WaitingBanner task={{ ...task('app', { appSessionId: 's-7' }), status: 'progress' }} readOnly={false} focusReply={false} />)
  expect(container).toBeEmptyDOMElement()
})
