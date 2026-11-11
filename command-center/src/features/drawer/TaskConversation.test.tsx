import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../../../shared/model.ts'
import { task as makeTask } from '../../../tests/store-builders.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { TaskConversation } from './TaskConversation.tsx'

let canSave = true
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))

const general = (over: Partial<Task> = {}) => makeTask({ id: 't-kevin', title: 'Give Kevin feedback', details: 'About the Jira tickets.', ...over })
const withChat = (messages: NonNullable<Task['chat']>['messages']) => general({ chat: { sessionId: 's1', startedAt: 1, messages } })
const panel = (task: Task) => <TaskConversation task={task} readOnly={false} atConversation={false} />

let sends: unknown[]
let opens: unknown[]
let release: (() => void) | undefined
let slow = false
let conversation: { messages: unknown[]; transcriptMissing: boolean } | undefined

beforeEach(() => {
  canSave = true
  sends = []
  opens = []
  release = undefined
  slow = false
  conversation = undefined
  toastStore.reset()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method !== 'POST') return conversation ? new Response(JSON.stringify(conversation)) : new Response('{}', { status: 404 })
      const body = JSON.parse(String(init.body))
      if (url.endsWith('/open')) {
        opens.push(body)
        return new Response('{}')
      }
      sends.push(body)
      if (slow) await new Promise<void>((resolve) => (release = resolve))
      return new Response('{}', { status: 202 })
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

/** Makes every POST answer with this status and error. */
const refuse = (status: number, error: string) =>
  vi.mocked(fetch).mockImplementation(async (_url, init) => (init?.method === 'POST' ? new Response(JSON.stringify({ error }), { status }) : new Response('{}', { status: 404 })))

describe('TaskConversation', () => {
  it('T08.02 saving controls are disabled with the reason while the server is unreachable, and work again when it is back', async () => {
    const user = userEvent.setup()
    canSave = false
    const { rerender } = render(panel(general()))
    const talk = screen.getByRole('button', { name: 'Talk to Claude about this' })
    expect(talk).toHaveAttribute('aria-disabled', 'true')
    expect(talk).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(talk).toHaveAccessibleDescription(CANNOT_SAVE_REASON)

    const chatting = withChat([{ from: 'claude', text: 'Hi', at: 1 }])
    rerender(panel(chatting))
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'hello{Enter}')
    const send = screen.getByRole('button', { name: 'Send' })
    expect(send).toHaveAttribute('aria-disabled', 'true')
    expect(send).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(send).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    expect(sends).toEqual([])

    canSave = true
    rerender(panel({ ...chatting }))
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
    await user.type(screen.getByRole('textbox', { name: 'Message' }), '{Enter}')
    expect(sends).toEqual([{ text: 'hello' }])
  })

  it('T08.02 Talk to Claude about this fills the composer with the title and details and sends nothing', async () => {
    const user = userEvent.setup()
    render(panel(general()))
    await user.click(screen.getByRole('button', { name: 'Talk to Claude about this' }))
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('Give Kevin feedback\n\nAbout the Jira tickets.')
    expect(sends).toEqual([])
    expect(screen.getByRole('region', { name: 'Claude' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus()
  })

  it('T08.02 the composer does not send while a reply is pending, keeps the text, and sends once it is over', async () => {
    const user = userEvent.setup()
    slow = true
    render(panel(withChat([{ from: 'claude', text: 'Hi', at: 1 }])))
    const input = screen.getByRole('textbox', { name: 'Message' })
    await user.type(input, 'first{Enter}')
    await waitFor(() => expect(screen.getByText('Claude is replying…')).toBeInTheDocument())
    await user.type(input, 'second{Enter}')
    expect(input).toHaveValue('second')
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(sends).toEqual([{ text: 'first' }])
    release!()
    await waitFor(() => expect(screen.queryByText('Claude is replying…')).toBeNull())
    await user.type(input, '{Enter}')
    expect(sends).toEqual([{ text: 'first' }, { text: 'second' }])
  })

  it('T08.02 a 409 from another tab keeps the text and shows nothing as failed (negative)', async () => {
    const user = userEvent.setup()
    refuse(409, 'Claude is still replying.')
    render(panel(withChat([{ from: 'claude', text: 'Hi', at: 1 }])))
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'again{Enter}')
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('again'))
    expect(toastStore.getState().current).toBeNull()
    expect(screen.queryByText(/Not sent/)).toBeNull()
  })

  it('T08.02 a failed message shows Not sent with Try again, which sends the same text (AC 3)', async () => {
    const user = userEvent.setup()
    render(panel(withChat([{ from: 'you', text: 'ask #scenario:error', at: 1, failed: true }])))
    expect(screen.getByText(/Not sent/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(sends).toEqual([{ text: 'ask #scenario:error' }])
  })

  it('T08.02 a refused send puts the text back and says why', async () => {
    const user = userEvent.setup()
    refuse(400, 'Write a message.')
    render(panel(withChat([{ from: 'claude', text: 'Hi', at: 1 }])))
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'oops{Enter}')
    await waitFor(() => expect(toastStore.getState().current?.text).toBe('Write a message.'))
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('oops')
  })

  it('T08.02 a gone transcript says so, keeps the saved messages and offers no way to continue', async () => {
    conversation = { messages: [{ from: 'you', text: 'old question', at: 1 }], transcriptMissing: true }
    render(panel(withChat([{ from: 'you', text: 'old question', at: 1 }])))
    expect(await screen.findByText("Can't continue this conversation: its transcript is gone.")).toBeInTheDocument()
    expect(screen.getByText('old question')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Continue in terminal' })).toBeNull()
  })

  it('T08.02 Continue in terminal and Open a copy in Claude ask the server to open it', async () => {
    const user = userEvent.setup()
    render(panel(withChat([{ from: 'claude', text: 'Hi', at: 1 }])))
    await user.click(screen.getByRole('button', { name: 'Continue in terminal' }))
    await user.click(screen.getByRole('button', { name: 'Open a copy in Claude' }))
    expect(opens).toEqual([{ as: 'terminal' }, { as: 'app' }])
    expect(screen.getByRole('button', { name: 'Open a copy in Claude' })).toHaveAccessibleDescription('Claude desktop imports a copy of this conversation.')
  })

  it('T08.02 what was said in a terminal shows too: the rebuilt conversation wins over the saved one', async () => {
    conversation = {
      messages: [
        { from: 'you', text: 'asked here', at: 1 },
        { from: 'claude', text: 'said in the terminal', at: 2 },
      ],
      transcriptMissing: false,
    }
    render(panel(withChat([{ from: 'you', text: 'asked here', at: 1 }])))
    expect(await screen.findByText('said in the terminal')).toBeInTheDocument()
  })
})
