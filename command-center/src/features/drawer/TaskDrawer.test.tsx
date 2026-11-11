import type { ReactNode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Store } from '../../../shared/model.ts'
import { project, store as makeStore, task } from '../../../tests/store-builders.ts'
import { cache, useLoaded } from '../../data/cache.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { activate, closeToast, toastStore } from '../toasts/useToast.ts'
import { TaskDrawer } from './TaskDrawer.tsx'

let canSave = true
let slowSaves = false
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
  slowSaves = false
  commands = []
  toastStore.reset()
  localStorage.clear()
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/commands') {
        const command = JSON.parse(String(init?.body))
        commands.push(command)
        if (slowSaves && command.type === 'task.patch') {
          // A save that takes a moment and leaves the task one rev on, as the server does.
          await new Promise((resolve) => setTimeout(resolve, 150))
          const before = data.tasks.find((t) => t.id === command.payload.id)!
          return json({ rev: 2, changed: [{ ...before, ...command.payload.set, rev: before.rev + 1 }], projects: [], fields: {} })
        }
        return json({ rev: 2, changed: [], fields: {}, ...(command.type === 'task.delete' ? { pendingDeleteId: 'pd1' } : {}) })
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

describe('T06.05 TaskDrawer Delete task', () => {
  it('T06.05 saving controls are disabled with the reason while the server is unreachable (AC 4)', async () => {
    canSave = false
    const { user, rerender } = await open(withTask())
    const remove = screen.getByRole('button', { name: 'Delete task' })
    expect(remove).toHaveAttribute('aria-disabled', 'true')
    expect(remove).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(remove).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(remove)
    expect(commands).toEqual([])

    canSave = true
    rerender(ui('/?task=t1'))
    expect(remove).toBeEnabled()
    expect(remove).not.toHaveAttribute('title')
    await user.click(remove)
    await waitFor(() => expect(commands.map((c) => c.type)).toEqual(['task.delete']))
  })

  it('T06.05 Delete task sends the delete with the rev it saw, closes the drawer and offers Undo without the other-tab notice', async () => {
    const { user } = await open(withTask())
    await user.click(screen.getByRole('button', { name: 'Delete task' }))
    await waitFor(() => expect(toastStore.getState().current?.text).toBe('Deleted “Write it”'))
    expect(commands).toEqual([{ type: 'task.delete', payload: { id: 't1' }, expect: { rev: 1 } }])
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(toastStore.getState().current?.action?.label).toBe('Undo')
  })

  it('T06.05 Undo goes through the pending delete and is not finalized after (AC 1)', async () => {
    const { user } = await open(withTask())
    await user.click(screen.getByRole('button', { name: 'Delete task' }))
    await waitFor(() => expect(toastStore.getState().current?.action).toBeDefined())
    await act(async () => void (await activate(toastStore.getState().current!)))
    expect(commands.map((c) => c.type)).toEqual(['task.delete', 'task.undoDelete'])
    expect(commands[1].payload).toEqual({ id: 'pd1' })
  })

  it('T06.05 closing the Undo toast finalizes the delete (AC 2)', async () => {
    const { user } = await open(withTask())
    await user.click(screen.getByRole('button', { name: 'Delete task' }))
    await waitFor(() => expect(toastStore.getState().current?.action).toBeDefined())
    act(() => closeToast())
    await waitFor(() => expect(commands.map((c) => c.type)).toEqual(['task.delete', 'pendingDelete.finalize']))
    expect(commands[1].payload).toEqual({ id: 'pd1' })
  })

  // Details, Priority and the title save on blur or at once; the Due date saves on blur too. Each leaves the task one rev on, and Delete must use it (CR06.05-01).
  it.each([
    ['Due', async (user: ReturnType<typeof userEvent.setup>) => {
      const due = screen.getByLabelText('Due', { exact: true })
      await user.click(due)
      fireEvent.change(due, { target: { value: '2026-12-01' } })
    }],
    ['Details', async (user: ReturnType<typeof userEvent.setup>) => user.type(screen.getByRole('textbox', { name: 'Details' }), ' more')],
    ['Priority', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('radio', { name: 'High' }))],
    ['title', async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByRole('button', { name: 'Edit title' }))
      await user.keyboard('Renamed')
    }],
  ])('T06.05 a %s save that is still on its way does not make Delete task go out with a stale rev (CR06.05-01)', async (_field, edit) => {
    slowSaves = true
    const { user } = await open(withTask())
    await edit(user)
    // Pressing Delete task moves focus, which is what saves a field that saves on blur.
    await user.click(screen.getByRole('button', { name: 'Delete task' }))
    await waitFor(() => expect(commands.map((c) => c.type)).toEqual(['task.patch', 'task.delete']))
    expect(commands[1]).toMatchObject({ payload: { id: 't1' }, expect: { rev: 2 } })
    await waitFor(() => expect(toastStore.getState().current?.action?.label).toBe('Undo'))
  })

  it('T06.05 a read-only project offers no Delete task (negative)', async () => {
    await open(makeStore([project('p1', { closedAt: 1 })], [task({ id: 't1', projectId: 'p1' })]))
    expect(screen.queryByRole('button', { name: 'Delete task' })).toBeNull()
  })

  it('T06.05 History lists what happened to the task', async () => {
    await open(withTask({ history: [{ at: Date.now(), status: 'pending', text: 'Created' }] }))
    expect(screen.getByRole('heading', { name: 'History' })).toBeInTheDocument()
    expect(screen.getByText('Created')).toBeInTheDocument()
  })
})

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
    for (const control of controls) expect(control).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(controls[0]).toHaveAttribute('aria-disabled', 'true')
    expect(controls[0]).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    for (const field of controls.slice(1)) expect(field).toBeDisabled()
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

describe('T06.10 Due flush', () => {
  const dueOf = () => screen.getByLabelText('Due', { exact: true })
  const dueTask = () => withTask({ due: '2026-11-06' })

  it('T06.10 a change still waiting when the drawer unmounts is sent once (AC 1)', async () => {
    const { unmount } = await open(dueTask())
    fireEvent.change(dueOf(), { target: { value: '2026-11-20' } })
    expect(commands).toEqual([])
    unmount()
    await waitFor(() => expect(commands).toHaveLength(1))
    expect(commands[0]).toMatchObject({ type: 'task.patch', payload: { id: 't1', set: { due: '2026-11-20' } }, expect: { due: '2026-11-06' } })
    await new Promise((r) => setTimeout(r, 700))
    expect(commands).toHaveLength(1)
  })

  it('T06.10 a change the timer already saved is not sent again on unmount', async () => {
    const { unmount } = await open(dueTask())
    fireEvent.change(dueOf(), { target: { value: '2026-11-20' } })
    await waitFor(() => expect(commands).toHaveLength(1), { timeout: 2000 })
    unmount()
    await new Promise((r) => setTimeout(r, 50))
    expect(commands).toHaveLength(1)
  })

  it('T06.10 pagehide sends the pending change with keepalive, once', async () => {
    const { unmount } = await open(dueTask())
    fireEvent.change(dueOf(), { target: { value: '2026-11-20' } })
    act(() => void window.dispatchEvent(new Event('pagehide')))
    await waitFor(() => expect(commands).toHaveLength(1))
    const call = vi.mocked(fetch).mock.calls.find(([url]) => url === '/api/commands')!
    expect(call[1]).toMatchObject({ keepalive: true })
    unmount()
    await new Promise((r) => setTimeout(r, 50))
    expect(commands).toHaveLength(1)
  })

  it('T06.10 pagehide still sends when the dropped event stream has turned saving off', async () => {
    const { rerender } = await open(dueTask())
    fireEvent.change(dueOf(), { target: { value: '2026-11-20' } })
    canSave = false
    rerender(ui('/?task=t1'))
    act(() => void window.dispatchEvent(new Event('pagehide')))
    await waitFor(() => expect(commands).toHaveLength(1))
  })

  it('T06.10 Escape drops the change: nothing is sent, also on unmount (AC 3)', async () => {
    const { user, unmount } = await open(dueTask())
    dueOf().focus()
    fireEvent.change(dueOf(), { target: { value: '2026-11-20' } })
    await user.keyboard('{Escape}')
    expect(dueOf()).toHaveValue('2026-11-06')
    unmount()
    await new Promise((r) => setTimeout(r, 700))
    expect(commands).toEqual([])
  })

  it('T06.10 a change put back to the saved date sends nothing on unmount (AC 4)', async () => {
    const { unmount } = await open(dueTask())
    fireEvent.change(dueOf(), { target: { value: '2026-11-20' } })
    fireEvent.change(dueOf(), { target: { value: '2026-11-06' } })
    unmount()
    await new Promise((r) => setTimeout(r, 700))
    expect(commands).toEqual([])
  })

  it('T06.10 nothing is sent on unmount while saving is off (AC 5)', async () => {
    const { rerender, unmount } = await open(dueTask())
    fireEvent.change(dueOf(), { target: { value: '2026-11-20' } })
    canSave = false
    rerender(ui('/?task=t1'))
    expect(dueOf()).toBeDisabled()
    unmount()
    await new Promise((r) => setTimeout(r, 700))
    expect(commands).toEqual([])
  })

  it('T06.10 the Priority label has the weight of the Due label (AC 6)', async () => {
    await open(dueTask())
    const css = document.createElement('style')
    css.textContent = '.cc-field__label > label { font-weight: 600; } .font-semibold { font-weight: 600; }'
    document.head.append(css)
    const weight = (el: Element) => getComputedStyle(el).fontWeight
    expect(weight(screen.getByText('Priority', { selector: 'span' }))).toBe(weight(screen.getByText('Due', { selector: 'label' })))
    css.remove()
  })
})
