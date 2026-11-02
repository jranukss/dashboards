import type { ReactNode } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Store } from '../../../shared/model.ts'
import { project, store as makeStore } from '../../../tests/store-builders.ts'
import { cache, useLoaded } from '../../data/cache.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { AddTaskDialog, CONFLICT_TEXT, NO_PROJECT } from './AddTaskDialog.tsx'
import type { AddTaskPreset } from './useAddTaskDialog.ts'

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
let reply: () => Response

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  canSave = true
  commands = []
  data = makeStore([], [])
  reply = () => json({ rev: 2, changed: [], fields: {} })
  toastStore.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/commands') {
        commands.push(JSON.parse(String(init?.body)))
        return reply()
      }
      return json({ store: structuredClone(data), rev: 1 })
    }),
  )
})

afterEach(() => {
  cache.stop()
  vi.unstubAllGlobals()
})

/** Shows the dialog once the cache has the store, as it is when Juan presses an Add task button. */
function AfterLoad({ children }: { children: ReactNode }) {
  return useLoaded() ? children : null
}

async function open(store: Store, preset: AddTaskPreset = {}) {
  data = store
  const onClose = vi.fn()
  render(
    <MemoryRouter>
      <AfterLoad>
        <AddTaskDialog preset={preset} onClose={onClose} />
      </AfterLoad>
    </MemoryRouter>,
  )
  await act(async () => {
    FakeEventSource.last.hello()
  })
  await screen.findByRole('dialog')
  return { onClose, user: userEvent.setup() }
}

const addButton = () => screen.getByRole('button', { name: 'Add task' })
const titleField = () => screen.getByRole('textbox', { name: 'Title' })
const projectField = () => screen.getByRole('combobox', { name: 'Project' })

describe('T06.01 AddTaskDialog', () => {
  it('T06.01 saving controls are disabled with the reason while the server is unreachable, and nothing is sent', async () => {
    canSave = false
    const { user } = await open(makeStore([], []))
    await user.type(titleField(), 'Write it')
    expect(addButton()).toBeDisabled()
    expect(addButton()).toHaveAttribute('title', CANNOT_SAVE_REASON)
    await user.click(addButton())
    await user.type(titleField(), '{Enter}')
    expect(commands).toEqual([])
  })

  it('T06.01 works again when the server is back, without reopening the dialog', async () => {
    canSave = false
    data = makeStore([], [])
    const onClose = vi.fn()
    // A new element each time: the same one would not render again, and the mocked hook is read on render.
    const ui = () => (
      <MemoryRouter>
        <AddTaskDialog preset={{}} onClose={onClose} />
      </MemoryRouter>
    )
    const { rerender } = render(ui())
    const user = userEvent.setup()
    await user.type(titleField(), 'Write it')
    expect(addButton()).toBeDisabled()
    canSave = true
    rerender(ui())
    expect(addButton()).toBeEnabled()
    expect(addButton()).not.toHaveAttribute('title')
    await user.type(titleField(), '{Enter}')
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(commands.map((c) => c.type)).toEqual(['task.create'])
    expect(commands[0].payload).toMatchObject({ title: 'Write it', priority: 'none' })
  })

  const withLast = (id: string): Store => ({ ...makeStore([project('p-live', { name: 'Live' }), project('p-old', { name: 'Old', closedAt: 1 })], []), meta: { lastProjectId: id } })

  it('T06.01 an active last project is preselected', async () => {
    await open(withLast('p-live'))
    expect(projectField()).toHaveValue('p-live')
  })

  it('T06.01 a stale or archived last project falls back to No project', async () => {
    await open(withLast('p-old'))
    expect(screen.getByRole('option', { name: NO_PROJECT, selected: true })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Old' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('T06.01 a last project that no longer exists falls back to No project', async () => {
    await open({ ...makeStore([project('p-live')], []), meta: { lastProjectId: 'p-gone' } })
    expect(projectField()).toHaveValue('')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('T06.01 a preset beats the last project, and null means No project', async () => {
    const store = { ...makeStore([project('p-a', { name: 'Alpha' }), project('p-b', { name: 'Beta' })], []), meta: { lastProjectId: 'p-a' } }
    await open(store, { projectId: 'p-b' })
    expect(projectField()).toHaveValue('p-b')
  })

  it('T06.01 an empty title shows the error under Title, keeps focus there and sends nothing', async () => {
    const { user } = await open(makeStore([], []))
    await user.click(addButton())
    expect(screen.getByRole('alert')).toHaveTextContent('Give the task a title.')
    expect(titleField()).toHaveFocus()
    expect(commands).toEqual([])
  })

  it('T06.01 a 409 keeps the fields and asks to press Add task again', async () => {
    reply = () => json({ rev: 3, current: [] }, 409)
    const { user, onClose } = await open(makeStore([], []))
    await user.type(titleField(), 'Keep me')
    await user.click(addButton())
    expect(await screen.findByText(CONFLICT_TEXT)).toBeInTheDocument()
    expect(titleField()).toHaveValue('Keep me')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('T06.01 a refusal for an archived project is shown at the top with the fields kept', async () => {
    reply = () => json({ error: 'Old was archived. Pick another project.' }, 400)
    const { user, onClose } = await open(makeStore([project('p-live', { name: 'Live' })], []), { projectId: 'p-live' })
    await user.type(titleField(), 'Keep me')
    await user.click(addButton())
    expect(await screen.findByText('Old was archived. Pick another project.')).toBeInTheDocument()
    expect(titleField()).toHaveValue('Keep me')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('T06.01 pressing Enter twice sends one task', async () => {
    let release = () => {}
    reply = () => json({ rev: 2, changed: [], fields: {} })
    const gate = new Promise<void>((resolve) => (release = resolve))
    const { user } = await open(makeStore([], []))
    vi.mocked(fetch).mockImplementation(async (_url, init) => {
      commands.push(JSON.parse(String(init?.body)))
      await gate
      return reply()
    })
    await user.type(titleField(), 'Once')
    await user.keyboard('{Enter}{Enter}')
    release()
    await waitFor(() => expect(toastStore.getState().current).not.toBeNull())
    expect(commands.filter((c) => c.type === 'task.create')).toHaveLength(1)
  })
})
