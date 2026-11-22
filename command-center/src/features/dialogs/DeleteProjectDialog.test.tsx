import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Command } from '../../../shared/commands.ts'
import type { Project, Task } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { UNSAVED_REASON } from '../archive/ArchiveProjectButton.tsx'
import { DeleteProjectButton } from '../projectContext/DeleteProjectButton.tsx'
import { activate, closeToast, toastStore } from '../toasts/useToast.ts'
import { DeleteProjectDialog } from './DeleteProjectDialog.tsx'

const project: Project = { id: 'p-1', name: 'Playground', color: 'cobalt', folder: 'C:\\work\\playground', createdAt: 1, rev: 4 }
let tasks: Task[] = []
let running = 0

let canSave = true
const sent: Command[] = []
let hold: Promise<void> | undefined
let answer: { changed: never[]; pendingDeleteId: string; stopFailures?: string[] } = { changed: [], pendingDeleteId: 'pd-1' }
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))
vi.mock('../../data/cache.ts', () => ({
  useLane: (_scope: unknown, status: string) => tasks.filter((t) => t.status === status),
  useConnection: () => 'connected',
  cache: { project: () => project },
}))
vi.mock('../archive/useRunningSessions.ts', () => ({ useRunningSessions: () => running }))
vi.mock('../../data/commands.ts', () => ({
  send: vi.fn(async (command: Command) => {
    sent.push(command)
    await hold
    return { kind: 'ok', result: answer }
  }),
}))

const task = (fields: Partial<Task>): Task => ({ id: 't', title: 't', details: '', status: 'pending', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1, ...fields })
const background = (id: string): Task => task({ id, status: 'progress', session: { kind: 'background', folder: 'f', prompt: 'p', startedAt: 1, pid: 7 } })

beforeEach(() => {
  canSave = true
  sent.length = 0
  hold = undefined
  answer = { changed: [], pendingDeleteId: 'pd-1' }
  tasks = []
  running = 0
  toastStore.reset()
})

const dialog = (onClose = () => {}): ReactNode => (
  <MemoryRouter>
    <DeleteProjectDialog project={project} onClose={onClose} />
  </MemoryRouter>
)

describe('T05.08 saving controls', () => {
  const page = (unsaved?: boolean): ReactNode => (
    <MemoryRouter>
      <DeleteProjectButton project={project} unsaved={unsaved} />
    </MemoryRouter>
  )

  it('T05.08 saving controls are disabled with the reason while the server is unreachable (AC 6)', async () => {
    const user = userEvent.setup()
    canSave = false
    const view = render(page())
    const button = screen.getByRole('button', { name: 'Delete project' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(button).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.tab()
    expect(button).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.click(button)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(sent).toEqual([])

    view.unmount()
    render(dialog())
    const confirm = screen.getByRole('button', { name: 'Delete project' })
    expect(confirm).toHaveAttribute('aria-disabled', 'true')
    expect(confirm).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(confirm).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(confirm)
    expect(sent).toEqual([])
  })

  it('T05.08 works again when the server is back, without a reload (AC 6)', async () => {
    const user = userEvent.setup()
    canSave = false
    const view = render(page())
    canSave = true
    view.rerender(page())
    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Delete project' })[1])
    expect(sent).toEqual([{ type: 'project.delete', payload: { id: 'p-1' }, expect: { rev: 4 } }])
  })

  it('T05.08 the server being unreachable wins over unsaved work for the title', () => {
    canSave = false
    render(page(true))
    expect(screen.getByRole('button', { name: 'Delete project' })).toHaveAttribute('title', CANNOT_SAVE_REASON)
  })

  it('T05.08 unsaved work disables Delete project with the same reason as Archive project and opens nothing', async () => {
    const user = userEvent.setup()
    render(page(true))
    const button = screen.getByRole('button', { name: 'Delete project' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('title', UNSAVED_REASON)
    expect(button).toHaveAccessibleDescription(UNSAVED_REASON)
    await user.click(button)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})

describe('T05.08 DeleteProjectDialog', () => {
  it('names the task count, the folder staying, and focuses Cancel (AC 1)', () => {
    tasks = ['a', 'b', 'c', 'd'].map((id) => task({ id })).concat(task({ id: 'e', status: 'done' }))
    render(dialog())
    const alert = screen.getByRole('alertdialog', { name: 'Delete Playground?' })
    expect(alert).toHaveAccessibleDescription('Playground and its 5 tasks are removed from Command Center. The folder and its files stay on disk.')
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(sent).toEqual([])
  })

  it('adds the sessions line only when sessions run, and words one task and no tasks', () => {
    tasks = [background('a'), background('b')]
    const view = render(dialog())
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('Playground and its 2 tasks are removed from Command Center. The folder and its files stay on disk. 2 Claude sessions stop.')
    tasks = [background('a')]
    view.rerender(dialog())
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('Playground and its 1 task is removed from Command Center. The folder and its files stay on disk. 1 Claude session stops.')
    tasks = []
    view.rerender(dialog())
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('Playground is removed from Command Center. The folder and its files stay on disk.')
  })

  it('T13.08 header Close is aria-disabled with the wait reason while busy and does nothing (AC 5)', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    let release = () => {}
    hold = new Promise<void>((resolve) => (release = resolve))
    render(
      <MemoryRouter>
        <DeleteProjectDialog project={project} onClose={onClose} />
      </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    const close = screen.getByRole('button', { name: 'Close' })
    close.focus()
    expect(close).toHaveFocus()
    expect(close).toHaveAttribute('aria-disabled', 'true')
    expect(close).toHaveAccessibleDescription('Waiting for the background runs to stop.')
    await user.click(close)
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onClose).not.toHaveBeenCalled()
    release()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('T13.08 header Close closes when idle (AC 6)', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <DeleteProjectDialog project={project} onClose={onClose} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: 'Close' })).not.toHaveAttribute('aria-disabled')
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(sent).toEqual([])
  })

  it('Cancel sends nothing (negative)', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(dialog(onClose))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
    expect(sent).toEqual([])
    expect(toastStore.getState().current).toBeNull()
  })

  it('T15.08 the line counts the Claude sessions the app runs and adds a live v1 run (AC 6)', () => {
    running = 2
    tasks = [background('a')]
    render(dialog())
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('Playground and its 1 task is removed from Command Center. The folder and its files stay on disk. 3 Claude sessions stop.')
  })

  it('T15.08 no sessions line when nothing is working or waiting (AC 4, negative)', () => {
    render(dialog())
    expect(screen.getByRole('alertdialog')).not.toHaveAccessibleDescription(/Claude sessions? stops?/)
  })

  it('T07.09 Escape sends nothing, and a run with no live process is not counted (AC 9, 11)', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    tasks = [background('a'), task({ id: 'dead', status: 'progress', session: { kind: 'background', folder: 'f', prompt: 'p', startedAt: 1 } })]
    render(dialog(onClose))
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/ 1 Claude session stops\.$/)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
    expect(sent).toEqual([])
  })

  it('T07.09 a run that could not be stopped still deletes, with the warning toast and Undo (AC 7)', async () => {
    const user = userEvent.setup()
    answer = { changed: [], pendingDeleteId: 'pd-1', stopFailures: ['it is stuck'] }
    render(dialog())
    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    expect(sent).toEqual([{ type: 'project.delete', payload: { id: 'p-1' }, expect: { rev: 4 } }])
    expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Deleted Playground, but couldn't stop a Claude run: it is stuck", action: { label: 'Undo' } })
  })

  it('confirming deletes expecting the rev; the toast offers Undo, which restores and does not finalize (AC 2)', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(dialog(onClose))
    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    expect(sent).toEqual([{ type: 'project.delete', payload: { id: 'p-1' }, expect: { rev: 4 } }])
    expect(onClose).toHaveBeenCalled()
    const shown = toastStore.getState().current!
    expect(shown).toMatchObject({ text: 'Deleted Playground', action: { label: 'Undo' } })

    activate(shown)
    await vi.waitFor(() => expect(sent.at(-1)).toEqual({ type: 'project.undoDelete', payload: { id: 'pd-1' } }))
    expect(sent.some((c) => c.type === 'pendingDelete.finalize')).toBe(false)
  })

  it('a toast that goes away without Undo makes the delete final (AC 3)', async () => {
    const user = userEvent.setup()
    render(dialog())
    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    closeToast()
    expect(sent.at(-1)).toEqual({ type: 'pendingDelete.finalize', payload: { id: 'pd-1' } })
  })
})
