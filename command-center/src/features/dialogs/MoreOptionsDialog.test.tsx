import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Project, Task } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { CUT_NOTE, resetStartState } from '../claude/startClaude.ts'
import { toastStore } from '../toasts/useToast.ts'
import { LiveBanner, NoConversation } from '../drawer/TaskStart.tsx'
import { ACCEPT_EDITS_LINE, ALLOW_COMMANDS_LINE, MoreOptionsDialog } from './MoreOptionsDialog.tsx'

const api = vi.hoisted(() => ({ startInClaude: vi.fn(), stopRun: vi.fn() }))
vi.mock('../../data/api.ts', async (original) => ({ ...(await original<typeof import('../../data/api.ts')>()), ...api }))
const canSave = vi.hoisted(() => ({ value: true }))
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave.value }))

const FOLDER = 'C:/work/playground'
const NO_CLI = "the Claude CLI wasn't found. See Settings → Machine."
const project = (over: Partial<Project> = {}): Project => ({ id: 'p', name: 'Playground', color: 'cobalt', folder: FOLDER, createdAt: 1, rev: 1, ...over })
const task = (over: Partial<Task> = {}): Task => ({ id: 't1', projectId: 'p', title: 'Fix login copy', details: 'The button says Sign on.', status: 'pending', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1, ...over })
const running = (over: Partial<NonNullable<Task['session']>> = {}) => task({ status: 'progress', session: { kind: 'background', folder: FOLDER, prompt: 'p', startedAt: 1, cliSessionId: 's', pid: 4242, ...over } })

beforeEach(() => toastStore.reset())
afterEach(() => {
  canSave.value = true
  resetStartState()
  api.startInClaude.mockReset()
  api.stopRun.mockReset()
})

test('T07.05 the prompt holds the title, a blank line and the details, and nothing offers a task picker, branch, worktree or pull request (AC 1)', () => {
  render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  expect(screen.getByRole('dialog', { name: 'Start “Fix login copy” in Claude' })).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Prompt' })).toHaveValue('Fix login copy\n\nThe button says Sign on.')
  expect(screen.getByRole('radio', { name: 'Claude desktop app' })).toBeChecked()
  expect(screen.getByText(FOLDER)).toBeInTheDocument()
  expect(screen.queryByText(/branch|worktree|pull request/i)).toBeNull()
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(screen.queryByText(ACCEPT_EDITS_LINE)).toBeNull()
})

test('T07.05 In the background names the permission mode: Accept edits by default, Allow commands when the project allows them (AC 3)', async () => {
  const { rerender } = render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  await userEvent.click(screen.getByRole('radio', { name: 'In the background' }))
  expect(screen.getByText(ACCEPT_EDITS_LINE)).toBeInTheDocument()
  rerender(<MoreOptionsDialog task={task()} project={project({ allowCommands: true })} onClose={() => undefined} />)
  expect(screen.getByText(ALLOW_COMMANDS_LINE)).toBeInTheDocument()
  expect(screen.queryByText(ACCEPT_EDITS_LINE)).toBeNull()
})

test('T07.05 Start sends the edited prompt and where it runs, and closes only when it started', async () => {
  const onClose = vi.fn()
  api.startInClaude.mockResolvedValueOnce({ ok: false, error: `Couldn't start Claude: ${NO_CLI}`, reason: NO_CLI })
  api.startInClaude.mockResolvedValueOnce({ ok: true, cut: false })
  render(<MoreOptionsDialog task={task()} project={project()} onClose={onClose} />)
  await userEvent.click(screen.getByRole('radio', { name: 'In the background' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt' }), { target: { value: 'Do it #scenario:slow' } })
  await userEvent.click(screen.getByRole('button', { name: 'Start in Claude' }))
  expect(api.startInClaude).toHaveBeenLastCalledWith('t1', { mode: 'background', prompt: 'Do it #scenario:slow' })
  expect(await screen.findByText(`Couldn't start Claude: ${NO_CLI}`, { selector: '[role="alert"]' })).toBeInTheDocument()
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getByRole('textbox', { name: 'Prompt' })).toHaveValue('Do it #scenario:slow')
  await userEvent.click(screen.getByRole('button', { name: 'Start in Claude' }))
  await act(async () => undefined)
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('T07.05 over 14,000 characters the cut note shows under the prompt, linked with aria-describedby, for the desktop app only', async () => {
  render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  const prompt = screen.getByRole('textbox', { name: 'Prompt' })
  expect(prompt).not.toHaveAttribute('aria-describedby')
  fireEvent.change(prompt, { target: { value: 'x'.repeat(14_001) } })
  const note = screen.getByText(CUT_NOTE)
  expect(prompt.getAttribute('aria-describedby')).toBe(note.id)
  await userEvent.click(screen.getByRole('radio', { name: 'In the background' }))
  expect(screen.queryByText(CUT_NOTE)).toBeNull()
  expect(prompt).not.toHaveAttribute('aria-describedby')
})

test('T07.05 saving controls are disabled with the reason while the server is unreachable, and send nothing (AC 7)', async () => {
  canSave.value = false
  const both = () => (
    <>
      <MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />
      <LiveBanner task={running()} readOnly={false} />
    </>
  )
  const { rerender } = render(both())
  for (const name of ['Start in Claude', 'Stop']) {
    const button = screen.getByRole('button', { name })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(button).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await userEvent.click(button)
  }
  expect(api.startInClaude).not.toHaveBeenCalled()
  expect(api.stopRun).not.toHaveBeenCalled()

  // The server is back: both work again, with no reload and no stale reason.
  canSave.value = true
  api.startInClaude.mockResolvedValue({ ok: true, cut: false })
  api.stopRun.mockResolvedValue({ ok: true, cut: false })
  rerender(both())
  for (const name of ['Start in Claude', 'Stop']) {
    expect(screen.getByRole('button', { name })).toBeEnabled()
    expect(screen.getByRole('button', { name })).not.toHaveAttribute('title')
    await userEvent.click(screen.getByRole('button', { name }))
  }
  expect(api.startInClaude).toHaveBeenCalledTimes(1)
  expect(api.stopRun).toHaveBeenCalledWith('t1')
})

test('T07.05 Stop shows for a live background run only: not for a stopped, a finished, a desktop or a read-only one (negative)', () => {
  const { container, rerender } = render(<LiveBanner task={running()} readOnly />)
  expect(container).toBeEmptyDOMElement()
  rerender(<LiveBanner task={running({ pid: undefined })} readOnly={false} />)
  expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  rerender(<LiveBanner task={running({ kind: 'desktop' })} readOnly={false} />)
  expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  rerender(<LiveBanner task={running({ pid: undefined, stopped: { by: 'you', at: 2 } })} readOnly={false} />)
  expect(screen.getByRole('status')).toHaveTextContent('Stopped by you')
  expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
})

test('T07.05 a refused Stop says why in a toast', async () => {
  api.stopRun.mockResolvedValue({ ok: false, error: 'Claude is not running on this task.' })
  render(<LiveBanner task={running()} readOnly={false} />)
  await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
  await act(async () => undefined)
  expect(toastStore.getState().current?.text).toBe('Claude is not running on this task.')
})

test('T07.07 a start failure from More options is announced once: in the dialog, no toast, no drawer line behind it (AC 10)', async () => {
  api.startInClaude.mockResolvedValue({ ok: false, error: `Couldn't start Claude: ${NO_CLI}`, reason: NO_CLI })
  render(<NoConversation task={task()} project={project()} />)
  await userEvent.click(screen.getByRole('button', { name: 'More options' }))
  const dialog = screen.getByRole('dialog')
  await userEvent.click(within(dialog).getByRole('radio', { name: 'In the background' }))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Start in Claude' }))
  const regions = await screen.findAllByText(`Couldn't start Claude: ${NO_CLI}`)
  expect(regions).toHaveLength(1)
  expect(regions[0]!.closest('[role="alert"], [role="status"]')).not.toBeNull()
  expect(screen.getByRole('dialog')).toContainElement(regions[0]!)
  expect(toastStore.getState().current).toBeNull()
})

test('T07.07 the cut note has no number, so a prompt cut by the link-length cap is never misreported (AC 11)', () => {
  expect(CUT_NOTE).toBe('Cut to fit Claude desktop. The full details stay on the task.')
  expect(CUT_NOTE).not.toMatch(/\d/)
})
