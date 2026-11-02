import { render, screen } from '@testing-library/react'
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
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('title', CANNOT_SAVE_REASON)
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
