import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParseResult } from '../../../shared/commandBar.ts'
import type { Store } from '../../../shared/model.ts'
import { project, store as makeStore, task } from '../../../tests/store-builders.ts'
import { cache, useLoaded } from '../../data/cache.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { CLAUDE_WAIT_MS, CommandBar } from './CommandBar.tsx'

let canSave = true
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))

class FakeEventSource {
  static last: FakeEventSource
  readonly listeners = new Map<string, ((event: Event) => void)[]>()
  constructor() {
    FakeEventSource.last = this
  }
  addEventListener(name: string, listener: (event: Event) => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener])
  }
  close() {}
  hello() {
    this.listeners.get('hello')?.forEach((l) => l(new MessageEvent('hello', { data: JSON.stringify({ connId: 'c', rev: 1 }) })))
  }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

let data: Store
let parses: { text: string; currentProjectId?: string }[]
let commands: { type: string; payload: Record<string, unknown> }[]
let answer: (signal?: AbortSignal | null) => Promise<Response>
let folderCheck: object

const proposal = (result: ParseResult) => async () => json(result)

beforeEach(() => {
  canSave = true
  parses = []
  commands = []
  folderCheck = { ok: true, path: 'C:/fixtures/dash' }
  answer = proposal({ result: 'proposal', proposal: { action: 'add_task', title: 'Hook up calendar', projectId: 'p-dash', due: '2026-11-13' } })
  data = makeStore([project('p-dash', { name: 'Dashboards' })], [task({ id: 't-1', title: 'Fix login copy', projectId: 'p-dash' })])
  toastStore.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/command/parse') {
        parses.push(JSON.parse(String(init?.body)))
        return answer(init?.signal)
      }
      if (url === '/api/folders/check') return json(folderCheck)
      if (url === '/api/commands') {
        commands.push(JSON.parse(String(init?.body)))
        return json({ rev: 2, changed: [], fields: {} })
      }
      return json({ store: structuredClone(data), rev: 1 })
    }),
  )
})

afterEach(() => {
  cache.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function AfterLoad({ children }: { children: React.ReactNode }) {
  return useLoaded() ? children : null
}

async function open(options?: Parameters<typeof userEvent.setup>[0]) {
  const onClose = vi.fn()
  const onEditInForm = vi.fn()
  const ui = () => (
    <MemoryRouter>
      <AfterLoad>
        <CommandBar onClose={onClose} onEditInForm={onEditInForm} />
      </AfterLoad>
    </MemoryRouter>
  )
  const view = render(ui())
  await act(async () => {
    FakeEventSource.last.hello()
  })
  await screen.findByRole('dialog', { name: 'Command bar' })
  return { onClose, onEditInForm, user: userEvent.setup(options), rerender: () => view.rerender(ui()) }
}

const input = () => screen.getByRole('textbox', { name: 'Tell Claude what to do' })
const confirm = () => screen.getByRole('button', { name: 'Add task' })

describe('T11.02 CommandBar', () => {
  it('T11.02 saving controls are disabled with the reason while the server is unreachable, and nothing is sent', async () => {
    canSave = false
    const { user, rerender, onClose } = await open()
    // Typing and parsing still work.
    await user.type(input(), 'add a task{Enter}')
    expect(await screen.findByText('Claude understood')).toBeInTheDocument()
    expect(parses).toHaveLength(1)
    expect(confirm()).toHaveAttribute('aria-disabled', 'true')
    expect(confirm()).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(confirm()).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(confirm())
    await user.type(input(), '{Enter}')
    expect(commands).toEqual([])
    expect(onClose).not.toHaveBeenCalled()

    // The server is back: the same bar works, with no reload.
    canSave = true
    rerender()
    expect(confirm()).toBeEnabled()
    expect(confirm()).not.toHaveAttribute('title')
    await user.click(confirm())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(commands).toHaveLength(1)
  })

  it('T11.02 unarchive is disabled with the reason too, and sends nothing', async () => {
    canSave = false
    answer = proposal({ result: 'archived', projectId: 'p-old', projectName: 'Old Site' })
    const { user } = await open()
    await user.type(input(), 'old site{Enter}')
    const button = await screen.findByRole('button', { name: 'Unarchive' })
    expect(screen.getByText('Old Site is archived.')).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(button).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(button)
    expect(commands).toEqual([])
  })

  it('T11.02 an understood command sends nothing until Enter, and Enter while reading does nothing', async () => {
    let release: (r: Response) => void = () => {}
    answer = () => new Promise((resolve) => (release = resolve))
    const { user } = await open()
    await user.type(input(), 'add a task{Enter}{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('Reading…')
    expect(parses).toHaveLength(1)
    await act(async () => release(json({ result: 'proposal', proposal: { action: 'add_task', title: 'Hook up calendar' } })))
    expect(await screen.findByText('Claude understood')).toBeInTheDocument()
    expect(screen.getByText('No project (general)')).toBeInTheDocument()
    expect(screen.getByText('Enter')).toBeInTheDocument()
    expect(commands).toEqual([])
  })

  it('T11.02 no answer in 20 s says Couldn’t reach Claude with Edit in form', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    // A fetch that never answers, and rejects once it is aborted, as the real one does.
    answer = (signal) => new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    const { user, onEditInForm } = await open({ advanceTimers: vi.advanceTimersByTime })
    await user.type(input(), 'add a task for the calendar{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('Reading…')
    await act(async () => void vi.advanceTimersByTime(CLAUDE_WAIT_MS))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't reach Claude.")
    await user.click(screen.getByRole('button', { name: 'Edit in form' }))
    expect(onEditInForm).toHaveBeenCalledWith('add a task for the calendar')
  })

  it('T11.02 an ambiguous move lists the candidates, arrows pick, and the picked task is the one moved', async () => {
    data = makeStore(
      [project('p-dash', { name: 'Dashboards' })],
      [task({ id: 't-a', title: 'Fix login copy', projectId: 'p-dash' }), task({ id: 't-b', title: 'Fix login button', projectId: 'p-dash' })],
    )
    answer = proposal({ result: 'proposal', proposal: { action: 'move', taskIds: ['t-a', 't-b'], status: 'done' } })
    const { user } = await open()
    await user.type(input(), 'move login to done{Enter}')
    expect(await screen.findByRole('listbox', { name: 'Which task?' })).toBeInTheDocument()
    expect(screen.getAllByRole('option')).toHaveLength(2)
    await user.keyboard('{ArrowDown}')
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Claude understood')).toBeInTheDocument()
    expect(commands).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Move to Done' }))
    await waitFor(() => expect(commands).toHaveLength(1))
    expect(commands[0]).toMatchObject({ type: 'task.move', payload: { id: 't-b', status: 'done' } })
  })

  it('T16.05 new session in a project shows the project, and a missing folder keeps the bar open with C-START-19 (AC 7, AC 8)', async () => {
    answer = proposal({ result: 'proposal', proposal: { action: 'new_session', projectId: 'p-dash' } })
    folderCheck = { ok: false, reason: 'missing' }
    const { user, onClose } = await open()
    await user.type(input(), 'new session in Dashboards{Enter}')
    expect(await screen.findByText('Claude understood')).toBeInTheDocument()
    expect(screen.getByText('Dashboards')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New session' }))
    expect(await screen.findByText("Couldn't start Claude: Dashboards's folder isn't on this machine any more.")).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    folderCheck = { ok: true, path: 'C:/fixtures/dash' }
    await user.click(screen.getByRole('button', { name: 'New session' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(commands).toEqual([])
  })

  it('T11.02 not understood shows the example and Edit in form, and the reason of an unreachable answer is never shown', async () => {
    answer = proposal({ result: 'unreachable', message: "Couldn't reach Claude.", reason: 'ENOENT secret stderr' })
    const { user } = await open()
    await user.type(input(), 'do the thing{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't reach Claude.")
    expect(screen.queryByText(/secret stderr/)).not.toBeInTheDocument()

    answer = proposal({ result: 'not-understood' })
    await user.type(input(), '!{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn\'t tell what to do. Try “add a task to Dashboards: …”.')
  })
})
