import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Store } from '../../shared/model.ts'
import { project, store as makeStore, task } from '../../tests/store-builders.ts'
import { cache } from '../data/cache.ts'
import { CANNOT_SAVE_REASON } from '../data/useCanSave.ts'
import { AddTaskProvider } from '../features/dialogs/AddTaskProvider.tsx'
import { GeneralTasks } from './GeneralTasks.tsx'

let canSave = true
vi.mock('../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../data/useCanSave.ts')>()), useCanSave: () => canSave }))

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
}

let data: Store
let commands: unknown[]

async function open(store: Store) {
  data = store
  render(
    <MemoryRouter>
      <AddTaskProvider>
        <GeneralTasks />
      </AddTaskProvider>
    </MemoryRouter>,
  )
  await act(async () => {
    FakeEventSource.last.listeners.get('hello')?.forEach((l) => l(new MessageEvent('hello', { data: JSON.stringify({ connId: 'c', rev: 1 }) })))
  })
  await screen.findByRole('heading', { level: 1, name: 'General tasks' })
}

beforeEach(() => {
  canSave = true
  commands = []
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/commands') commands.push(JSON.parse(String(init?.body)))
      return new Response(JSON.stringify(url === '/api/commands' ? { rev: 2, changed: [], fields: {} } : { store: structuredClone(data), rev: 1 }))
    }),
  )
})

afterEach(() => {
  cache.stop()
  vi.unstubAllGlobals()
})

it('T06.06 shows only general tasks, in three lanes, with no project dot', async () => {
  await open(makeStore([project('alpha')], [task({ id: 'g1', title: 'Call Kevin' }), task({ id: 'p1', title: 'Project work', projectId: 'alpha' })]))
  expect(screen.getByRole('button', { name: /^Call Kevin/ })).toBeInTheDocument()
  expect(screen.queryByText('Project work')).toBeNull()
  expect(screen.getAllByRole('region')).toHaveLength(3)
  expect(document.querySelector('.cc-task__project')).toBeNull()
})

it('T06.06 an empty page has one Add task in the board, inside Pending', async () => {
  await open(makeStore([project('alpha')], []))
  expect(screen.getByRole('heading', { name: 'No general tasks yet' })).toBeInTheDocument()
  expect(document.querySelectorAll('.cc-board button.cc-btn').length).toBe(1)
  expect(screen.getAllByRole('button', { name: 'Add task' })).toHaveLength(2)
  expect(screen.queryByRole('button', { name: 'Add task to General tasks' })).toBeNull()
})

it('T06.06 saving controls are disabled with the reason while the server is unreachable', async () => {
  const user = userEvent.setup()
  canSave = false
  await open(makeStore([], [task({ id: 'g1', title: 'Call Kevin' }), task({ id: 'g2', title: 'Plan trip' })]))
  expect(screen.getByRole('button', { name: 'Move Call Kevin' })).toHaveAttribute('title', CANNOT_SAVE_REASON)
  await user.click(screen.getByRole('button', { name: 'Move Call Kevin' }))
  const items = await screen.findAllByRole('menuitem')
  expect(items.length).toBeGreaterThan(0)
  await waitFor(() => items.forEach((item) => expect(item).toHaveAttribute('title', CANNOT_SAVE_REASON)))
  for (const item of items) {
    expect(item).toBeDisabled()
    await user.click(item)
  }
  await user.keyboard('{Escape}')
  // Add task submit.
  await user.click(screen.getByRole('button', { name: 'Add task' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add task' })
  const submit = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'Add task')!
  expect(submit).toHaveAttribute('aria-disabled', 'true')
  expect(submit).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(submit).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  expect(commands).toEqual([])
})

it('T06.06 saving controls work again when the server is back, without a reload', async () => {
  const user = userEvent.setup()
  await open(makeStore([], [task({ id: 'g1', title: 'Call Kevin' }), task({ id: 'g2', title: 'Plan trip' })]))
  expect(screen.getByRole('button', { name: 'Move Call Kevin' })).not.toHaveAttribute('title', CANNOT_SAVE_REASON)
  await user.click(screen.getByRole('button', { name: 'Move Call Kevin' }))
  expect(await screen.findByRole('menuitem', { name: 'Done' })).toBeEnabled()
})

it('T06.06 the Pending Add row is named Add task to General tasks and reads Add task', async () => {
  await open(makeStore([], [task({ id: 'g1', title: 'Call Kevin' })]))
  const row = screen.getByRole('button', { name: 'Add task to General tasks' })
  expect(row).toHaveTextContent(/^Add task$/)
  expect(row).toHaveClass('cc-lane__add')
})
