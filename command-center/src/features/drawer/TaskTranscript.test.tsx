import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ClaudeSession, Task } from '../../../shared/model.ts'
import type { TranscriptLine } from '../../data/api.ts'
import { SessionConversation, SessionDetails, TRANSCRIPT_POLL_MS } from './TaskTranscript.tsx'

const api = vi.hoisted(() => ({ fetchTranscript: vi.fn() }))
vi.mock('../../data/api.ts', async (original) => ({ ...(await original<typeof import('../../data/api.ts')>()), ...api }))
const cached = vi.hoisted(() => ({ session: undefined as ClaudeSession | undefined }))
vi.mock('../../data/cache.ts', async (original) => ({ ...(await original<typeof import('../../data/cache.ts')>()), useSession: () => cached.session }))

const T0 = new Date('2026-11-08T09:00:00').getTime()
const line = (i: number, from: TranscriptLine['from'], text: string): TranscriptLine => ({ i, from, text, at: T0 + i * 60_000 })
const task = (over: Partial<Task> = {}): Task => ({
  id: 't1', projectId: 'p', title: 'Add divide', details: '', status: 'progress', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1,
  session: { kind: 'background', folder: 'C:/work/playground', prompt: 'p', startedAt: T0, cliSessionId: 'c', model: 'sonnet' },
  ...over,
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  // jsdom has no layout: the log never scrolls.
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  vi.useRealTimers()
  api.fetchTranscript.mockReset()
  cached.session = undefined
})

const settle = () => act(() => vi.advanceTimersByTimeAsync(0))

test('T07.07 tool steps are one quiet line each, never raw JSON (AC 4)', async () => {
  api.fetchTranscript.mockResolvedValue({ lines: [line(0, 'you', 'Fix it'), line(1, 'tool', 'Edited calc.py'), line(2, 'tool', 'Ran npm test'), line(3, 'claude', 'On it.')], missing: false })
  render(<SessionConversation task={task()} atConversation={false} />)
  await settle()
  const log = screen.getByRole('log')
  expect(log).toHaveTextContent('Edited calc.py')
  expect(log).toHaveTextContent('Ran npm test')
  expect(log.textContent).not.toMatch(/[{}]|tool_use|file_path/)
  expect(log.querySelectorAll('.cc-msg--tool')).toHaveLength(2)
  expect(log.querySelector('.cc-msg--final')).toBeNull()
})

test('T07.07 a finished session ends with Claude\'s final message highlighted (AC 3)', async () => {
  api.fetchTranscript.mockResolvedValue({ lines: [line(0, 'you', 'Tidy the README'), line(1, 'claude', 'Done. The README is tidy.')], missing: false })
  render(<SessionConversation task={task({ status: 'review' })} atConversation={false} />)
  await settle()
  const final = screen.getByRole('log').querySelector('.cc-msg--final')
  expect(final).toHaveTextContent("Claude's final message")
  expect(final).toHaveTextContent('Done. The README is tidy.')
})

test('T07.07 new lines appear on the next read and earlier pages load on request (AC 2)', async () => {
  api.fetchTranscript.mockImplementation(async (_id: string, before?: number) =>
    before === undefined ? { lines: [line(5, 'claude', 'Newest')], earlier: 5, missing: false } : { lines: [line(0, 'tool', 'Read a.ts')], earlier: undefined, missing: false },
  )
  render(<SessionConversation task={task()} atConversation={false} />)
  await settle()
  api.fetchTranscript.mockImplementation(async (_id: string, before?: number) =>
    before === undefined ? { lines: [line(5, 'claude', 'Newest'), line(6, 'claude', 'Even newer')], earlier: 5, missing: false } : { lines: [line(0, 'tool', 'Read a.ts')], missing: false },
  )
  await act(() => vi.advanceTimersByTimeAsync(TRANSCRIPT_POLL_MS))
  expect(screen.getByRole('log')).toHaveTextContent('Even newer')

  vi.useRealTimers()
  await userEvent.click(screen.getByRole('button', { name: 'Show earlier messages' }))
  expect(api.fetchTranscript).toHaveBeenLastCalledWith('t1', 5)
  expect(await screen.findByText('Read a.ts')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Show earlier messages' })).toBeNull()
})

test('T07.07 a session whose transcript is gone says so instead of an empty log', async () => {
  api.fetchTranscript.mockResolvedValue({ lines: [], missing: true })
  render(<SessionConversation task={task()} atConversation={false} />)
  await settle()
  expect(screen.getByRole('status')).toHaveTextContent("Claude's transcript for this session is gone")
  expect(screen.queryByRole('log')).toBeNull()
})

test('T07.07 a v1 background run shows Folder, Runs in, Model and Started, and there is no Unlink (AC 5)', () => {
  render(<SessionDetails task={task()} now={T0 + 60_000} />)
  const terms = screen.getAllByRole('term').map((t) => t.textContent)
  expect(terms).toEqual(['Folder', 'Runs in', 'Model', 'Started'])
  expect(screen.getByText('C:/work/playground')).toBeInTheDocument()
  expect(screen.getByText('The background')).toBeInTheDocument()
  expect(screen.getByText('sonnet')).toBeInTheDocument()
  expect(screen.getByText('09:00')).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryByText(/unlink/i)).toBeNull()
})

const appTask = () => task({ session: { kind: 'app', appSessionId: 's1', folder: 'C:/work/playground', prompt: 'p', startedAt: T0 } })
const record = (over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id: 's1', claudeSessionId: 'c', accountId: 'system', owner: { kind: 'task', taskId: 't1' }, cwd: 'C:/work/record', title: 'Add divide', view: 'chat', permissionMode: 'auto', model: 'Opus 5.5',
  state: 'idle', createdAt: T0, updatedAt: T0, rev: 1, ...over,
})
const detail = () => Object.fromEntries(screen.getAllByRole('term').map((t) => [t.textContent, t.nextElementSibling?.textContent]))

test('T18.06 an app session reads folder, view, permissions and model from its record; no Runs in (AC 1, AC 2)', () => {
  cached.session = record()
  const { rerender } = render(<SessionDetails task={appTask()} now={T0 + 60_000} />)
  expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual(['Folder', 'View', 'Permissions', 'Model', 'Started'])
  expect(detail()).toEqual({ Folder: 'C:/work/record', View: 'Chat', Permissions: 'Auto', Model: 'Opus 5.5', Started: '09:00' })
  expect(screen.queryByText(/runs in|the background/i)).toBeNull()
  cached.session = record({ view: 'terminal', model: 'sonnet', permissionMode: 'acceptEdits' })
  rerender(<SessionDetails task={appTask()} now={T0 + 60_000} />)
  expect(detail()).toMatchObject({ View: 'Terminal', Model: 'Sonnet', Permissions: 'Accept edits' })
  cached.session = record({ permissionMode: 'default' })
  rerender(<SessionDetails task={appTask()} now={T0 + 60_000} />)
  expect(detail().Permissions).toBe('Ask')
})

test('T18.06 no model on the record shows the default wording (AC 3)', () => {
  cached.session = record({ model: undefined })
  render(<SessionDetails task={appTask()} now={T0 + 60_000} />)
  expect(detail().Model).toBe("Claude Code's default")
  expect(screen.queryByText('Not known yet')).toBeNull()
})

test('T18.06 record not cached yet: only Folder and Started, and the rest fills in later (AC 4)', () => {
  const { rerender } = render(<SessionDetails task={appTask()} now={T0 + 60_000} />)
  expect(detail()).toEqual({ Folder: 'C:/work/playground', Started: '09:00' })
  cached.session = record()
  rerender(<SessionDetails task={appTask()} now={T0 + 60_000} />)
  expect(detail()).toMatchObject({ View: 'Chat', Model: 'Opus 5.5' })
})

test('T07.07 after Show earlier messages focus moves to the log and the lines being read keep their place (QA07.07-01, BUG-074)', async () => {
  api.fetchTranscript.mockImplementation(async (_id: string, before?: number) =>
    before === undefined ? { lines: [line(5, 'claude', 'Newest')], earlier: 5, missing: false } : { lines: [line(0, 'tool', 'Read a.ts')], missing: false },
  )
  render(<SessionConversation task={task()} atConversation={false} />)
  await settle()
  const log = screen.getByRole('log')
  let height = 400
  Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => height })
  log.scrollTop = 0
  const button = screen.getByRole('button', { name: 'Show earlier messages' })
  button.focus()
  vi.useRealTimers()
  height = 400
  await userEvent.click(button)
  // The earlier line adds 150 px above: the offset grows by as much, so the same lines stay in view.
  await screen.findByText('Read a.ts')
  expect(screen.queryByRole('button', { name: 'Show earlier messages' })).toBeNull()
  expect(log).toHaveFocus()
  expect(screen.queryByRole('button', { name: 'New message' })).toBeNull()
})

test('T07.07 a repeated identical tool step shows the New message pill while Juan has scrolled up (QA07.07-02)', async () => {
  api.fetchTranscript.mockResolvedValue({ lines: [line(0, 'you', 'Fix it'), line(1, 'tool', 'Searched for refresh')], missing: false })
  render(<SessionConversation task={task()} atConversation={false} />)
  await settle()
  const log = screen.getByRole('log')
  Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => 1000 })
  Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => 100 })
  log.scrollTop = 0
  fireEvent.scroll(log)
  expect(screen.queryByRole('button', { name: 'New message' })).toBeNull()

  // The same step again: sender, time and text equal the last line's, only its place is new.
  api.fetchTranscript.mockResolvedValue({ lines: [line(0, 'you', 'Fix it'), line(1, 'tool', 'Searched for refresh'), line(2, 'tool', 'Searched for refresh')], missing: false })
  await act(() => vi.advanceTimersByTimeAsync(TRANSCRIPT_POLL_MS))
  expect(screen.getByRole('button', { name: 'New message' })).toBeInTheDocument()
})
