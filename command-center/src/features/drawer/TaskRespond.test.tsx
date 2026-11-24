import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Task } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { OpenInClaude, WaitingBanner } from './TaskRespond.tsx'

const api = vi.hoisted(() => ({ replyToClaude: vi.fn(), openSession: vi.fn() }))
vi.mock('../../data/api.ts', async (original) => ({ ...(await original<typeof import('../../data/api.ts')>()), ...api }))
const openApp = vi.hoisted(() => vi.fn())
vi.mock('../claude/useOpenAppSession.ts', () => ({ useOpenAppSession: () => openApp }))
const canSave = vi.hoisted(() => ({ value: true }))
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave.value }))

const task = (kind: 'desktop' | 'background' | 'app', over: Partial<NonNullable<Task['session']>> = {}): Task => ({
  id: 't1', projectId: 'p', title: 'Choose a retry policy', details: '', status: 'waiting', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1,
  session: { kind, folder: 'C:/p', prompt: 'x', startedAt: 1, cliSessionId: 'cli-1', desktopSessionId: kind === 'desktop' ? 'local_1' : undefined, question: 'Retry three times, or fail fast?', askedAt: Date.now() - 120_000, ...over },
})

beforeEach(() => toastStore.reset())
afterEach(() => {
  canSave.value = true
  api.replyToClaude.mockReset()
  api.openSession.mockReset()
  openApp.mockReset()
})

test('T07.06 saving controls are disabled with the reason while the server is unreachable', () => {
  canSave.value = false
  const both = () => (
    <>
      <WaitingBanner task={task('desktop')} readOnly={false} focusReply={false} />
      <WaitingBanner task={{ ...task('background'), id: 't2' }} readOnly={false} focusReply={false} />
    </>
  )
  const { rerender } = render(both())
  const respond = screen.getByRole('button', { name: 'Respond' })
  expect(respond).toHaveAttribute('aria-disabled', 'true')
  expect(respond).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(respond).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  fireEvent.click(respond)
  const box = screen.getByRole('textbox', { name: 'Your answer' })
  fireEvent.change(box, { target: { value: 'use exponential' } })
  const send = screen.getByRole('button', { name: 'Send reply' })
  expect(send).toHaveAttribute('aria-disabled', 'true')
  expect(send).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(send).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(api.openSession).not.toHaveBeenCalled()
  expect(api.replyToClaude).not.toHaveBeenCalled()

  // The server is back: both work again, with no reload.
  canSave.value = true
  rerender(both())
  expect(screen.getByRole('button', { name: 'Respond' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Send reply' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Send reply' })).not.toHaveAttribute('title')
})

test('T07.06 an empty reply disables Send reply, and Enter sends nothing (negative)', async () => {
  const user = userEvent.setup()
  render(<WaitingBanner task={task('background')} readOnly={false} focusReply={false} />)
  const send = screen.getByRole('button', { name: 'Send reply' })
  expect(send).toBeDisabled()
  await user.type(screen.getByRole('textbox', { name: 'Your answer' }), '   {Enter}')
  expect(send).toBeDisabled()
  expect(api.replyToClaude).not.toHaveBeenCalled()
  expect(screen.getByText('Enter sends · Shift+Enter for a new line')).toBeInTheDocument()
})

test('T07.06 Enter sends, Shift+Enter adds a line, and the box clears with a toast once sent', async () => {
  api.replyToClaude.mockResolvedValue({ ok: true, cut: false })
  const user = userEvent.setup()
  render(<WaitingBanner task={task('background')} readOnly={false} focusReply />)
  const box = screen.getByRole('textbox', { name: 'Your answer' })
  await waitFor(() => expect(box).toHaveFocus())
  await user.type(box, 'use exponential{Shift>}{Enter}{/Shift}backoff{Enter}')
  expect(api.replyToClaude).toHaveBeenCalledWith('t1', 'use exponential\nbackoff')
  await waitFor(() => expect(box).toHaveValue(''))
  expect(toastStore.getState().current?.text).toBe('Reply sent. Claude is working again.')
})

test('T07.06 a failed reply keeps the text and shows the reason (AC 6)', async () => {
  api.replyToClaude.mockResolvedValue({ ok: false, error: "Couldn't send your reply: Claude ended with exit code 1", reason: 'Claude ended with exit code 1' })
  const user = userEvent.setup()
  render(<WaitingBanner task={task('background')} readOnly={false} focusReply={false} />)
  const box = screen.getByRole('textbox', { name: 'Your answer' })
  await user.type(box, 'hello')
  await user.click(screen.getByRole('button', { name: 'Send reply' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Claude ended with exit code 1')
  expect(box).toHaveValue('hello')
  expect(toastStore.getState().current?.text).toBe("Couldn't send your reply: Claude ended with exit code 1")
})

test('T07.06 a desktop question shows the whole text, Respond and the caption, and no reply box; a read-only board shows nothing', async () => {
  const { container, rerender } = render(<WaitingBanner task={task('desktop')} readOnly={false} focusReply={false} />)
  expect(screen.getByText('Retry three times, or fail fast?')).toBeInTheDocument()
  expect(screen.getByText('Opens this conversation in the Claude desktop app. Answer there.')).toBeInTheDocument()
  expect(screen.queryByRole('textbox')).toBeNull()
  api.openSession.mockResolvedValue({ ok: true })
  await userEvent.click(screen.getByRole('button', { name: 'Respond' }))
  expect(api.openSession).toHaveBeenCalledWith('t1', 'conversation')
  rerender(<WaitingBanner task={task('desktop')} readOnly focusReply={false} />)
  expect(container).toBeEmptyDOMElement()
})

test('T07.06 a stopped background run has the box without a question; a live one has none (negative)', () => {
  const { container, rerender } = render(<WaitingBanner task={task('background', { question: undefined, stopped: { by: 'archive', at: 1 } })} readOnly={false} focusReply={false} />)
  expect(screen.getByRole('textbox', { name: 'Your answer' })).toBeInTheDocument()
  expect(screen.queryByText(/Claude is asking/)).toBeNull()
  rerender(<WaitingBanner task={task('background', { pid: 123 })} readOnly={false} focusReply={false} />)
  expect(container).toBeEmptyDOMElement()
})

test('T07.06 Open in Claude reads by session kind and Settings, and a fallback says so', async () => {
  api.openSession.mockResolvedValue({ ok: true, fellBack: 'terminal' })
  const { rerender } = render(<OpenInClaude task={task('desktop')} />)
  expect(screen.getByRole('button', { name: 'Open in Claude' })).toBeEnabled()
  rerender(<OpenInClaude task={task('background')} />)
  await userEvent.click(screen.getByRole('button', { name: 'Open a copy in Claude' }))
  expect(api.openSession).toHaveBeenCalledWith('t1', 'copy')
  await waitFor(() => expect(toastStore.getState().current?.text).toBe("Opened in a terminal because Claude desktop didn't respond"))
})

test('T16.03 a session the app runs has Respond, which opens its page and shows no reply box', async () => {
  const user = userEvent.setup()
  render(<WaitingBanner task={task('app', { appSessionId: 's-7' })} readOnly={false} focusReply={false} />)
  expect(screen.getByText('Retry three times, or fail fast?')).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: 'Your answer' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Respond' }))
  expect(openApp).toHaveBeenCalledWith('s-7')
  expect(api.openSession).not.toHaveBeenCalled()
})

test('T16.03 an app task without its session record, or one that is not waiting, shows no banner (negative)', () => {
  const { container, rerender } = render(<WaitingBanner task={task('app')} readOnly={false} focusReply={false} />)
  expect(container).toBeEmptyDOMElement()
  rerender(<WaitingBanner task={{ ...task('app', { appSessionId: 's-7' }), status: 'progress' }} readOnly={false} focusReply={false} />)
  expect(container).toBeEmptyDOMElement()
})
