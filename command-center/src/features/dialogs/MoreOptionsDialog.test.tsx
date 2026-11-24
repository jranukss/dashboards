import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ClaudeSession, Project, Task } from '../../../shared/model.ts'
import { cache } from '../../data/cache.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { HELPER_UNREACHABLE } from '../session/chatText.ts'
import { CLI_MISSING, CUT_NOTE, resetStartState } from '../claude/startClaude.ts'
import { toastStore } from '../toasts/useToast.ts'
import { LiveBanner, NoConversation } from '../drawer/TaskStart.tsx'
import { EMPTY_PROMPT_REASON, MoreOptionsDialog } from './MoreOptionsDialog.tsx'

const api = vi.hoisted(() => ({ stopRun: vi.fn() }))
vi.mock('../../data/api.ts', async (original) => ({ ...(await original<typeof import('../../data/api.ts')>()), ...api }))
const sessions = vi.hoisted(() => ({ createSession: vi.fn() }))
vi.mock('../../data/sessions.ts', async (original) => ({ ...(await original<typeof import('../../data/sessions.ts')>()), ...sessions }))
const canSave = vi.hoisted(() => ({ value: true }))
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave.value }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('react-router', async (original) => ({ ...(await original<typeof import('react-router')>()), useNavigate: () => navigate }))

const FOLDER = 'C:/work/playground'
const NO_CLI = 'Claude Code was not found at C:/nope/claude'
const project = (over: Partial<Project> = {}): Project => ({ id: 'p', name: 'Playground', color: 'cobalt', folder: FOLDER, createdAt: 1, rev: 1, ...over })
const task = (over: Partial<Task> = {}): Task => ({ id: 't1', projectId: 'p', title: 'Fix login copy', details: 'The button says Sign on.', status: 'pending', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1, ...over })
const running = (over: Partial<NonNullable<Task['session']>> = {}) => task({ status: 'progress', session: { kind: 'background', folder: FOLDER, prompt: 'p', startedAt: 1, cliSessionId: 's', pid: 4242, ...over } })
const made = (): ClaudeSession => ({ id: 's-1', claudeSessionId: 'c-1', owner: { kind: 'task', taskId: 't1' }, cwd: FOLDER, title: 'Fix login copy', view: 'chat', permissionMode: 'plan', state: 'working', createdAt: 1, updatedAt: 1, rev: 1 })
const startButton = () => within(screen.getByRole('dialog')).getByRole('button', { name: 'Start in Claude' })
const PAGE = { state: { focus: 'composer' } }

beforeEach(() => {
  toastStore.reset()
  vi.spyOn(cache, 'task').mockReturnValue(task())
  vi.spyOn(cache, 'project').mockReturnValue(project())
  vi.spyOn(cache, 'settleSession').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.restoreAllMocks()
  canSave.value = true
  resetStartState()
  api.stopRun.mockReset()
  sessions.createSession.mockReset()
  navigate.mockReset()
})

test('T16.04 the prompt holds the title, a blank line and the details; the fields come in order and nothing offers a task picker, branch or worktree (AC 13)', () => {
  render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  expect(screen.getByRole('dialog', { name: 'Start “Fix login copy” in Claude' })).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Prompt' })).toHaveValue('Fix login copy\n\nThe button says Sign on.')
  expect(screen.getByText(FOLDER)).toBeInTheDocument()
  expect(screen.getAllByRole('radiogroup').map((g) => g.getAttribute('aria-label'))).toEqual(['Permissions', 'Opens in'])
  expect(screen.queryByText(/branch|worktree|pull request/i)).toBeNull()
  expect(screen.queryByText(/skip all permissions|bypass/i)).toBeNull()
})

test('T16.04 four modes with project default (AC 2, AC 3)', () => {
  const { unmount } = render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  const group = screen.getByRole('radiogroup', { name: 'Permissions' })
  expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Ask', 'Accept edits', 'Auto', 'Plan'])
  expect(within(group).getByRole('radio', { name: 'Accept edits' })).toBeChecked()
  unmount()
  // Auto preselected when the project allows it.
  render(<MoreOptionsDialog task={task()} project={project({ allowCommands: true })} onClose={() => undefined} />)
  expect(screen.getByRole('radio', { name: 'Auto' })).toBeChecked()
})

test('T16.04 each group points at the caption of its selected option with aria-describedby (AC 13)', async () => {
  render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  const permissions = screen.getByRole('radiogroup', { name: 'Permissions' })
  expect(permissions).toHaveAccessibleDescription('Claude edits files in this folder without asking. It asks before anything else.')
  await userEvent.click(screen.getByRole('radio', { name: 'Plan' }))
  expect(permissions).toHaveAccessibleDescription('Claude only reads and plans. It shows you the plan before it changes anything.')
  const opens = screen.getByRole('radiogroup', { name: 'Opens in' })
  expect(opens).toHaveAccessibleDescription('Opens the conversation here, in Command Center.')
  expect(within(opens).getByRole('radio', { name: 'Chat' })).toBeChecked()
  expect(within(opens).getByRole('radio', { name: 'Terminal' })).toBeDisabled()
  expect(within(opens).getByRole('radio', { name: 'Terminal' })).toHaveAttribute('title', 'Comes with the terminal view')
})

test('T16.04 empty prompt disables Start with the reason (AC 12)', async () => {
  render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  expect(startButton()).not.toHaveAttribute('aria-disabled')
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt' }), { target: { value: '   ' } })
  expect(startButton()).toHaveAttribute('aria-disabled', 'true')
  expect(startButton()).toHaveAccessibleDescription(EMPTY_PROMPT_REASON)
  expect(EMPTY_PROMPT_REASON).toBe('Write a prompt to start.')
  await userEvent.click(startButton())
  expect(sessions.createSession).not.toHaveBeenCalled()
})

test('T16.04 defaults on every open: nothing is remembered (AC 6)', async () => {
  const { unmount } = render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  await userEvent.click(screen.getByRole('radio', { name: 'Plan' }))
  await userEvent.click(screen.getByRole('radio', { name: "Don't open" }))
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Model' }), 'haiku')
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt' }), { target: { value: 'Other' } })
  unmount()
  render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  expect(screen.getByRole('radio', { name: 'Accept edits' })).toBeChecked()
  expect(screen.getByRole('radio', { name: 'Chat' })).toBeChecked()
  expect(screen.getByRole('combobox', { name: 'Model' })).toHaveValue('')
  expect(screen.getByRole('textbox', { name: 'Prompt' })).toHaveValue('Fix login copy\n\nThe button says Sign on.')
})

test("T16.04 Model offers Claude Code's default first, then Opus, Sonnet and Haiku", () => {
  render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  const options = within(screen.getByRole('combobox', { name: 'Model' })).getAllByRole('option')
  expect(options.map((o) => o.textContent)).toEqual(["Claude Code's default", 'Opus', 'Sonnet', 'Haiku'])
})

test('T16.04 Start sends the edited prompt, mode and model whole, settles the record, opens the page and closes (AC 4)', async () => {
  const onClose = vi.fn()
  sessions.createSession.mockResolvedValue({ ok: true, sessionId: 's-1', session: made() })
  render(<MoreOptionsDialog task={task()} project={project()} onClose={onClose} />)
  const long = `Do it ${'x'.repeat(19_000)}`
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt' }), { target: { value: long } })
  await userEvent.click(screen.getByRole('radio', { name: 'Plan' }))
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Model' }), 'haiku')
  await userEvent.click(startButton())
  await act(async () => undefined)
  expect(sessions.createSession).toHaveBeenCalledWith({ owner: { kind: 'task', taskId: 't1' }, prompt: long, permissionMode: 'plan', model: 'haiku', view: 'chat' })
  expect(cache.settleSession).toHaveBeenCalledWith(made())
  expect(navigate).toHaveBeenCalledWith('/sessions/s-1', PAGE)
  expect(onClose).toHaveBeenCalledTimes(1)
})

test("T16.04 Don't open opens nothing and toasts C-START-18 with Open (AC 5)", async () => {
  sessions.createSession.mockResolvedValue({ ok: true, sessionId: 's-1', session: made() })
  render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  await userEvent.click(screen.getByRole('radio', { name: "Don't open" }))
  await userEvent.click(startButton())
  await act(async () => undefined)
  expect(navigate).not.toHaveBeenCalled()
  const shown = toastStore.getState().current!
  expect(shown.text).toBe('Claude started on “Fix login copy”.')
  expect(shown.action?.label).toBe('Open')
  void shown.action!.run()
  expect(navigate).toHaveBeenCalledWith('/sessions/s-1', PAGE)
})

test('T16.04 a refused start stays in the dialog with the reason (C-START-20 for a missing Claude Code) and the prompt as typed; nothing opens', async () => {
  const onClose = vi.fn()
  sessions.createSession.mockResolvedValueOnce({ ok: false, status: 422, error: `Couldn't start Claude: ${NO_CLI}`, reason: NO_CLI })
  render(<MoreOptionsDialog task={task()} project={project()} onClose={onClose} />)
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt' }), { target: { value: 'Do it' } })
  await userEvent.click(startButton())
  expect(await screen.findByText(`Couldn't start Claude: ${CLI_MISSING}`, { selector: '[role="alert"]' })).toBeInTheDocument()
  expect(screen.queryByText(/C:\/nope/)).toBeNull()
  expect(onClose).not.toHaveBeenCalled()
  expect(navigate).not.toHaveBeenCalled()
  expect(screen.getByRole('textbox', { name: 'Prompt' })).toHaveValue('Do it')
})

test('T16.04 onStart is told when Start is pressed, before the answer, and not when Start is disabled (QA16.04-01)', async () => {
  const onStart = vi.fn()
  sessions.createSession.mockReturnValue(new Promise(() => undefined))
  render(<MoreOptionsDialog task={task()} project={project()} onStart={onStart} onClose={() => undefined} />)
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt' }), { target: { value: ' ' } })
  await userEvent.click(startButton())
  expect(onStart).not.toHaveBeenCalled()
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt' }), { target: { value: 'Go' } })
  await userEvent.click(startButton())
  expect(onStart).toHaveBeenCalledTimes(1)
})

test('T16.04 Start is disabled with C-CHAT-15 while the helper is unreachable, and sends nothing', async () => {
  canSave.value = false
  render(<MoreOptionsDialog task={task()} project={project()} onClose={() => undefined} />)
  expect(startButton()).toHaveAttribute('aria-disabled', 'true')
  expect(startButton()).toHaveAccessibleDescription(HELPER_UNREACHABLE)
  await userEvent.click(startButton())
  expect(sessions.createSession).not.toHaveBeenCalled()
})

test('T07.05 saving controls are disabled with the reason while the server is unreachable, and send nothing (AC 7)', async () => {
  canSave.value = false
  render(<LiveBanner task={running()} readOnly={false} />)
  const button = screen.getByRole('button', { name: 'Stop' })
  expect(button).toHaveAttribute('aria-disabled', 'true')
  expect(button).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(button).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  await userEvent.click(button)
  expect(api.stopRun).not.toHaveBeenCalled()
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
  sessions.createSession.mockResolvedValue({ ok: false, status: 422, error: `Couldn't start Claude: ${CLI_MISSING}`, reason: NO_CLI })
  render(<NoConversation task={task()} project={project()} />)
  await userEvent.click(screen.getByRole('button', { name: 'More options' }))
  const dialog = screen.getByRole('dialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Start in Claude' }))
  const regions = await screen.findAllByText(`Couldn't start Claude: ${CLI_MISSING}`)
  expect(regions).toHaveLength(1)
  expect(regions[0]!.closest('[role="alert"], [role="status"]')).not.toBeNull()
  expect(screen.getByRole('dialog')).toContainElement(regions[0]!)
  expect(toastStore.getState().current).toBeNull()
})

test('T07.07 the cut note has no number, so a prompt cut by the link-length cap is never misreported (AC 11)', () => {
  expect(CUT_NOTE).toBe('Cut to fit Claude desktop. The full details stay on the task.')
  expect(CUT_NOTE).not.toMatch(/\d/)
})
