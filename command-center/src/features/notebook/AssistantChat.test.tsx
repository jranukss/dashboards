import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Notebook } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { AssistantChat } from './AssistantChat.tsx'

let canSave = true
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))

const DUE = '2026-10-20'
const book = (chat: Notebook['chat']): Notebook => ({
  id: 'weekly-sync',
  name: 'Weekly sync notes',
  dueWeekday: 2,
  instructions: '',
  clients: [{ id: 'g', name: 'Globex' }],
  entries: [{ id: 'e1', clientId: 'g', text: 'Kickoff is Monday.', raw: 'x', at: 1, cycle: DUE }],
  chat,
})

let calls: { url: string; body: unknown }[]
beforeEach(() => {
  canSave = true
  calls = []
  toastStore.reset()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init?.body)) })
      return new Response('{}', { status: 202 })
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

it('T10.03 saving controls are disabled with the reason while the server is unreachable', async () => {
  const user = userEvent.setup()
  const { rerender } = render(<AssistantChat notebook={book(undefined)} due={DUE} />)
  const input = screen.getByRole('textbox', { name: 'Message' })
  await user.type(input, 'initech moved the call')
  expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()

  canSave = false
  rerender(<AssistantChat notebook={book(undefined)} due={DUE} />)
  expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(screen.getByRole('button', { name: 'Send' })).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  await user.click(screen.getByRole('button', { name: 'Send' }))
  await user.type(input, '{Enter}')
  expect(calls).toEqual([])
  expect(input).toHaveValue('initech moved the call')

  canSave = true
  rerender(<AssistantChat notebook={book(undefined)} due={DUE} />)
  expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
  await user.type(input, '{Enter}')
  expect(calls).toEqual([{ url: '/api/notebook/send', body: { text: 'initech moved the call' } }])
})

it('T10.03 a sent message shows at once and the composer is disabled until the reply', async () => {
  const user = userEvent.setup()
  render(<AssistantChat notebook={book(undefined)} due={DUE} />)
  await user.type(screen.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')
  expect(screen.getByText('hello')).toBeInTheDocument()
  expect(screen.getByText('Assistant is writing…')).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Message' })).toBeDisabled()
})

it('T10.03 a refused send gives the text back to the composer and says why (negative: not lost)', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'The Assistant is still writing.' }), { status: 409 })))
  const user = userEvent.setup()
  render(<AssistantChat notebook={book(undefined)} due={DUE} />)
  await user.type(screen.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')
  expect(await screen.findByDisplayValue('hello')).toBeEnabled()
  expect(screen.queryByText('Assistant is writing…')).toBeNull()
})

it('T10.03 receipts: one per note filed, Undo posts the note id, and an undone one reads Undone', async () => {
  const chat = {
    cycle: DUE,
    sessionId: 's',
    messages: [
      { from: 'you' as const, text: 'globex kickoff', at: 1 },
      { from: 'assistant' as const, text: 'Filed it.', at: 2, filed: ['e1', 'e2'], undone: ['e2'] },
    ],
  }
  const user = userEvent.setup()
  render(<AssistantChat notebook={book(chat)} due={DUE} />)
  expect(screen.getByText(/Filed under Globex:/)).toBeInTheDocument()
  expect(screen.getAllByText(/Undone\./)).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Undo: Kickoff is Monday.' }))
  expect(calls).toEqual([{ url: '/api/notebook/undo-filed', body: { entryId: 'e1' } }])
})

it('T10.03 a failed message shows Not sent with Try again, and Try again sends the same text (AC 3)', async () => {
  const chat = { cycle: DUE, sessionId: 's', messages: [{ from: 'you' as const, text: 'globex kickoff', at: 1, failed: true }] }
  const user = userEvent.setup()
  render(<AssistantChat notebook={book(chat)} due={DUE} />)
  expect(screen.getByText('globex kickoff')).toBeInTheDocument()
  expect(screen.getByText(/Not sent/)).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Message' })).toBeEnabled()
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(calls).toEqual([{ url: '/api/notebook/send', body: { text: 'globex kickoff' } }])
})

it("T10.03 last week's chat is not shown (this week's session only)", () => {
  const chat = { cycle: '2026-10-13', sessionId: 's', messages: [{ from: 'you' as const, text: 'old news', at: 1 }] }
  render(<AssistantChat notebook={book(chat)} due={DUE} />)
  expect(screen.queryByText('old news')).toBeNull()
  expect(screen.getByText('Tell me what happened this week.')).toBeInTheDocument()
})

it('T10.03 focus never falls to body: Undo and Try again leave focus in the log (CR10.03-01)', async () => {
  const chat = {
    cycle: DUE,
    sessionId: 's',
    messages: [
      { from: 'assistant' as const, text: 'Filed it.', at: 2, filed: ['e1'] },
      { from: 'you' as const, text: 'globex kickoff', at: 3, failed: true },
    ],
  }
  const user = userEvent.setup()
  const { rerender } = render(<AssistantChat notebook={book(chat)} due={DUE} />)
  screen.getByRole('button', { name: 'Undo: Kickoff is Monday.' }).focus()
  await user.keyboard('{Enter}')
  rerender(<AssistantChat notebook={book({ ...chat, messages: [{ ...chat.messages[0]!, undone: ['e1'] }, chat.messages[1]!] })} due={DUE} />)
  expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
  expect(screen.getByRole('log')).toHaveFocus()

  screen.getByRole('button', { name: 'Try again' }).focus()
  await user.keyboard('{Enter}')
  rerender(<AssistantChat notebook={book({ ...chat, messages: [chat.messages[0]!, { from: 'you', text: 'globex kickoff', at: 3 }] })} due={DUE} />)
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  expect(document.body).not.toHaveFocus()
  expect(screen.getByRole('log')).toHaveFocus()
})

it('T10.03 a retry that fails again re-enables the composer even if the in-between state was never seen (CR10.03-05)', async () => {
  const failed = (): NonNullable<Notebook['chat']> => ({ cycle: DUE, sessionId: 's', messages: [{ from: 'you', text: 'globex kickoff', at: 1, failed: true }] })
  const user = userEvent.setup()
  const { rerender } = render(<AssistantChat notebook={book(failed())} due={DUE} />)
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(screen.getByRole('textbox', { name: 'Message' })).toBeDisabled()
  // The failed mark came back as a new record without a not-failed state in between.
  rerender(<AssistantChat notebook={book(failed())} due={DUE} />)
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toBeEnabled())
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})

it('T10.08 receipt Undo is disabled with the reason while the server is unreachable', async () => {
  const chat = {
    cycle: DUE,
    sessionId: 's',
    messages: [{ from: 'assistant' as const, text: 'Filed them.', at: 2, filed: ['e1', 'e2'] }],
  }
  const two = { ...book(chat), entries: [...book(chat).entries, { id: 'e2', clientId: 'g', text: 'Budget is approved.', raw: 'y', at: 2, cycle: DUE }] }
  const user = userEvent.setup()
  canSave = false
  const { rerender } = render(<AssistantChat notebook={two} due={DUE} />)
  const undos = screen.getAllByRole('button', { name: /^Undo:/ })
  expect(undos).toHaveLength(2)
  for (const undo of undos) {
    expect(undo).toHaveAttribute('aria-disabled', 'true')
    expect(undo).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(undo).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(undo)
  }
  expect(calls).toEqual([])
  expect(toastStore.getState().current).toBeNull()

  canSave = true
  rerender(<AssistantChat notebook={two} due={DUE} />)
  expect(screen.getAllByRole('button', { name: /^Undo:/ })[0]).toBeEnabled()
  expect(screen.getAllByRole('button', { name: /^Undo:/ })[0]).not.toHaveAttribute('title')
  await user.click(screen.getByRole('button', { name: 'Undo: Kickoff is Monday.' }))
  expect(calls).toEqual([{ url: '/api/notebook/undo-filed', body: { entryId: 'e1' } }])
})
