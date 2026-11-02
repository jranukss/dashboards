import type { ReactNode } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Store } from '../../../shared/model.ts'
import { project, store as makeStore, task } from '../../../tests/store-builders.ts'
import { cache, useLoaded } from '../../data/cache.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { TaskDrawer } from './TaskDrawer.tsx'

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

let data: Store
let commands: { type: string; payload: Record<string, unknown> }[]

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  canSave = true
  commands = []
  toastStore.reset()
  localStorage.clear()
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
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
  vi.unstubAllGlobals()
})

function AfterLoad({ children }: { children: ReactNode }) {
  return useLoaded() ? children : null
}

const ui = (entry: string) => (
  <MemoryRouter initialEntries={[entry]}>
    <AfterLoad>
      <TaskDrawer />
    </AfterLoad>
  </MemoryRouter>
)

async function open(store: Store, entry = '/?task=t1') {
  data = store
  const view = render(ui(entry))
  await act(async () => {
    FakeEventSource.last.hello()
  })
  await screen.findByRole('dialog')
  return { ...view, user: userEvent.setup() }
}

const withTask = (over = {}) => makeStore([project('p1', { name: 'Playground' })], [task({ id: 't1', title: 'Write it', projectId: 'p1', details: 'Old details', ...over })])

describe('T06.04 TaskDrawer', () => {
  it('T06.04 saving controls are disabled with the reason while the server is unreachable, and nothing is sent (AC 9)', async () => {
    canSave = false
    const { user, rerender } = await open(withTask())
    const controls = [
      screen.getByRole('button', { name: 'Edit title' }),
      screen.getByRole('textbox', { name: 'Details' }),
      screen.getByRole('combobox', { name: 'Move to' }),
      screen.getByRole('combobox', { name: 'Project' }),
      screen.getByLabelText('Due', { exact: true }),
    ]
    for (const control of controls) {
      expect(control).toBeDisabled()
      expect(control).toHaveAttribute('title', CANNOT_SAVE_REASON)
    }
    const high = screen.getByRole('radio', { name: 'High' })
    expect(high).toBeDisabled()
    expect(high.closest('[title]')).toHaveAttribute('title', CANNOT_SAVE_REASON)
    await user.click(high)
    await user.click(controls[0])
    expect(commands).toEqual([])

    // Back: the same controls save again without reopening the drawer.
    canSave = true
    rerender(ui('/?task=t1'))
    for (const control of controls) expect(control).toBeEnabled()
    expect(controls[0]).toHaveAttribute('title', 'Edit title')
    expect(controls[1]).not.toHaveAttribute('title')
    await user.click(high)
    await waitFor(() => expect(commands.map((c) => c.type)).toEqual(['task.patch']))
    expect(commands[0].payload).toEqual({ id: 't1', set: { priority: 'high' } })
  })

  it('T06.04 an archived project makes every field read-only without a reason tooltip and with no Edit title pen (AC 6)', async () => {
    data = makeStore([project('p1', { name: 'Old', closedAt: 1 })], [task({ id: 't1', title: 'Write it', projectId: 'p1' })])
    await open(data)
    expect(screen.queryByRole('button', { name: 'Edit title' })).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Details' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Details' })).not.toHaveAttribute('title')
    expect(screen.getByText('Read-only while the project is archived')).toBeInTheDocument()
  })

  it('T06.04 details: Escape reverts a typed change first, the draft is kept per task, and blur saves it', async () => {
    const { user } = await open(withTask())
    const details = screen.getByRole('textbox', { name: 'Details' })
    await user.type(details, ' and more')
    expect(localStorage.getItem('cc:draft:t1')).toBe('Old details and more')
    await user.keyboard('{Escape}')
    expect(details).toHaveValue('Old details')
    expect(localStorage.getItem('cc:draft:t1')).toBeNull()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.type(details, '!')
    await user.tab()
    await waitFor(() => expect(commands.map((c) => c.type)).toEqual(['task.patch']))
    expect(commands[0]).toMatchObject({ payload: { id: 't1', set: { details: 'Old details!' } }, expect: { details: 'Old details' } })
    await waitFor(() => expect(localStorage.getItem('cc:draft:t1')).toBeNull())
  })

  it('T06.04 a draft left behind comes back when the drawer opens again', async () => {
    localStorage.setItem('cc:draft:t1', 'Half a thought')
    await open(withTask())
    expect(screen.getByRole('textbox', { name: 'Details' })).toHaveValue('Half a thought')
    expect(commands).toEqual([])
  })

  it('T06.04 an unknown task id closes the drawer without a toast', async () => {
    data = withTask()
    render(ui('/?task=nope'))
    await act(async () => {
      FakeEventSource.last.hello()
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(toastStore.getState().current).toBeNull()
  })
})
