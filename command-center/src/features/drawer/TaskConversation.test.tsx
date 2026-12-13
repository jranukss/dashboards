import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeSession, Task } from '../../../shared/model.ts'
import { task as makeTask } from '../../../tests/store-builders.ts'
import type { ConversationSession } from '../../data/api.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { TaskConversation } from './TaskConversation.tsx'

let canSave = true
let sessions: ClaudeSession[] = []
let adopted: ConversationSession
const settled: ClaudeSession[] = []
const adoptConversation = vi.fn(async (_taskId: string) => adopted)

vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))
vi.mock('../../data/api.ts', async (original) => ({ ...(await original<typeof import('../../data/api.ts')>()), adoptConversation: (taskId: string) => adoptConversation(taskId) }))
vi.mock('../../data/cache.ts', async (original) => {
  const real = await original<typeof import('../../data/cache.ts')>()
  return { ...real, useLoaded: () => true, useSessions: () => sessions, cache: { ...real.cache, settleSession: (s: ClaudeSession) => settled.push(s) } }
})

const general = (over: Partial<Task> = {}) => makeTask({ id: 't-steven', title: 'Help Steven', details: 'About the Agent SDK.', ...over })
const withChat = () =>
  general({
    chat: { sessionId: 'fx-chat', startedAt: 1, messages: [{ from: 'you', text: 'What is the quickest way?', at: 1 }, { from: 'claude', text: 'Start with the loop.', at: 2 }] },
  })
const session = (over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id: 's1',
  claudeSessionId: 'fx-chat',
  accountId: 'system',
  owner: { kind: 'task', taskId: 't-steven' },
  cwd: 'C:/fixtures/conversations',
  title: 'Help Steven',
  view: 'chat',
  permissionMode: 'default',
  readOnly: true,
  state: 'idle',
  createdAt: 1,
  updatedAt: 1,
  rev: 1,
  ...over,
})

function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{pathname + search}</p>
}
const panel = (task: Task, readOnly = false) => (
  <MemoryRouter initialEntries={['/general?task=t-steven']}>
    <Routes>
      <Route path="*" element={<><TaskConversation task={task} readOnly={readOnly} atConversation={false} /><Where /></>} />
    </Routes>
  </MemoryRouter>
)

beforeEach(() => {
  canSave = true
  sessions = []
  settled.length = 0
  adoptConversation.mockClear()
  adopted = { ok: true, session: session() }
})
afterEach(() => vi.clearAllMocks())

describe('TaskConversation', () => {
  it('T18.02 a conversation with a session shows one row with the read-only line, and no composer (AC 6)', () => {
    sessions = [session({ state: 'working' })]
    render(panel(withChat()))
    const row = screen.getByRole('link', { name: /Help Steven/ })
    expect(row).toHaveAttribute('href', '/sessions/s1')
    expect(row).toHaveTextContent("Claude can read files and search the web. It can't change anything.")
    expect(row).toHaveTextContent('Working')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /Send/ })).toBeNull()
    expect(adoptConversation).not.toHaveBeenCalled()
  })

  it('T18.02 a saved v1 conversation is turned into its session the first time, and the cache takes it', async () => {
    render(panel(withChat()))
    expect(screen.getByText('Opening the conversation…')).toBeInTheDocument()
    await waitFor(() => expect(settled).toEqual([adopted.ok && adopted.session]))
    expect(adoptConversation).toHaveBeenCalledTimes(1)
    expect(adoptConversation).toHaveBeenCalledWith('t-steven')
  })

  it('T18.02 a saved conversation whose transcript is gone shows its messages read-only with the note, and Talk starts a fresh one (AC 3)', async () => {
    adopted = { ok: false, gone: true, error: "Can't continue this conversation: its transcript is gone." }
    const user = userEvent.setup()
    render(panel(withChat()))
    expect(await screen.findByText("Can't continue this conversation: its transcript is gone.")).toBeInTheDocument()
    expect(screen.getByText('What is the quickest way?')).toBeInTheDocument()
    expect(screen.getByText('Start with the loop.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Talk to Claude about this' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/sessions/new?for=t-steven')
  })

  it('T18.02 an adoption that failed says why and offers Try again, which asks again', async () => {
    adopted = { ok: false, gone: false, error: "Command Center's server isn't reachable." }
    const user = userEvent.setup()
    render(panel(withChat()))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't open this conversation: Command Center's server isn't reachable.")
    expect(screen.queryByText(/transcript is gone/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Talk to Claude about this' })).toBeNull()
    adopted = { ok: true, session: session() }
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(settled).toHaveLength(1))
    expect(adoptConversation).toHaveBeenCalledTimes(2)
  })

  it('T18.02 with no conversation, Talk to Claude about this opens the session page prefilled for the task, and nothing is made yet (AC 6)', async () => {
    const user = userEvent.setup()
    render(panel(general()))
    await user.click(screen.getByRole('button', { name: 'Talk to Claude about this' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/sessions/new?for=t-steven')
    expect(adoptConversation).not.toHaveBeenCalled()
  })

  it('T18.02 Talk to Claude about this is disabled with the reason while the server is unreachable, and in an archived project', async () => {
    const user = userEvent.setup()
    canSave = false
    const { unmount } = render(panel(general()))
    const talk = screen.getByRole('button', { name: 'Talk to Claude about this' })
    expect(talk).toHaveAttribute('aria-disabled', 'true')
    expect(talk).toHaveAttribute('title', CANNOT_SAVE_REASON)
    await user.click(talk)
    expect(screen.getByTestId('where')).toHaveTextContent('/general?task=t-steven')
    unmount()

    canSave = true
    render(panel(general(), true))
    expect(screen.getByRole('button', { name: 'Talk to Claude about this' })).toBeDisabled()
  })

  it('T18.02 a fresh session started after the transcript went keeps the old messages readable under its row', () => {
    sessions = [session({ claudeSessionId: 'new-id' })]
    render(panel(withChat()))
    expect(screen.getByRole('link', { name: /Help Steven/ })).toBeInTheDocument()
    expect(screen.getByText('Start with the loop.')).toBeInTheDocument()
    expect(screen.queryByText(/transcript is gone/)).toBeNull()
  })
})
