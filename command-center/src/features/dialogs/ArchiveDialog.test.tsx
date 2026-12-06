import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Command } from '../../../shared/commands.ts'
import type { Project, Task } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { ArchivedBanner } from '../archive/ArchivedBanner.tsx'
import { ArchiveProjectButton } from '../archive/ArchiveProjectButton.tsx'
import { toastStore } from '../toasts/useToast.ts'
import { ArchiveDialog } from './ArchiveDialog.tsx'

const project: Project = { id: 'p-1', name: 'Playground', color: 'cobalt', folder: 'C:\\work\\playground', createdAt: 1, rev: 4 }
const archived: Project = { ...project, closedAt: Date.UTC(2026, 9, 10, 12) }
let tasks: Task[] = []
let running = 0

let canSave = true
const sent: Command[] = []
let hold: Promise<void> | undefined
let answer: { changed: never[]; stopFailures?: string[] } = { changed: [] }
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

beforeEach(() => {
  canSave = true
  sent.length = 0
  hold = undefined
  answer = { changed: [] }
  tasks = []
  running = 0
  toastStore.reset()
})

const page = (): ReactNode => (
  <MemoryRouter>
    <ArchiveProjectButton project={project} />
    <ArchivedBanner project={archived} />
  </MemoryRouter>
)

describe('T05.07 saving controls', () => {
  it('T05.07 saving controls are disabled with the reason while the server is unreachable (AC 7)', async () => {
    const user = userEvent.setup()
    canSave = false
    const view = render(page())
    for (const name of ['Archive project', 'Unarchive project']) {
      const button = screen.getByRole('button', { name })
      expect(button).toHaveAttribute('title', CANNOT_SAVE_REASON)
      expect(button).toHaveAttribute('aria-disabled', 'true')
      expect(button).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
      button.focus()
      expect(button).toHaveFocus()
      await user.keyboard('{Enter}')
      await user.click(button)
    }
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sent).toEqual([])

    canSave = true
    view.rerender(page())
    expect(screen.getByRole('button', { name: 'Archive project' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Unarchive project' }))
    expect(sent).toEqual([{ type: 'project.unarchive', payload: { id: 'p-1' }, expect: { rev: 4 } }])
  })

  it('T05.07 the dialog confirm is disabled with the reason and sends nothing while the server is unreachable (AC 7)', async () => {
    const user = userEvent.setup()
    canSave = false
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={() => {}} />
      </MemoryRouter>,
    )
    const confirm = screen.getByRole('button', { name: 'Archive project' })
    expect(confirm).toHaveAttribute('aria-disabled', 'true')
    expect(confirm).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(confirm).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(confirm)
    expect(sent).toEqual([])
  })

  it('T05.07 the Archive project button is disabled while the project has not loaded and opens nothing (BUG-039)', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ArchiveProjectButton project={undefined} />
      </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', { name: 'Archive project' }))
    expect(screen.getByRole('button', { name: 'Archive project' })).toBeDisabled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('T05.07 ArchiveDialog', () => {
  it('shows only the lines that apply and Cancel sends nothing (AC 2)', async () => {
    const user = userEvent.setup()
    tasks = [task({ id: 'a', due: new Date(Date.now() + 86_400_000).toLocaleDateString('sv') }), task({ id: 'b' })]
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={onClose} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('dialog', { name: 'Archive Playground?' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['2 open tasks stay as they are', '1 task is due in the next 7 days and leaves Due dates.'])
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
    expect(sent).toEqual([])
  })

  it('T15.08 the sessions line counts the Claude sessions the app runs, and names the stop and the kept conversations (AC 1)', () => {
    running = 2
    tasks = [task({ id: 'a' })]
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1 open task stays as it is', '2 Claude sessions stop now; their conversations are kept.'])
  })

  it('T15.08 one session reads in the singular, and the line adds to a live v1 run', () => {
    running = 1
    tasks = [task({ id: 'a', status: 'progress', session: { kind: 'background', folder: 'f', prompt: 'p', startedAt: 1, pid: 7 } })]
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.getByText('2 Claude sessions stop now; their conversations are kept.')).toBeInTheDocument()
  })

  it('T15.08 no sessions line when nothing is working or waiting (AC 4, negative)', () => {
    running = 0
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/Claude sessions? stops?/)).toBeNull()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('T07.09 Escape sends nothing, and the runs line counts only runs with a live process (AC 9, 11)', async () => {
    const user = userEvent.setup()
    tasks = [task({ id: 'a', status: 'progress', session: { kind: 'background', folder: 'f', prompt: 'p', startedAt: 1, pid: 7 } }), task({ id: 'dead', status: 'progress', session: { kind: 'background', folder: 'f', prompt: 'p', startedAt: 1 } })]
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={onClose} />
      </MemoryRouter>,
    )
    expect(screen.getByText('1 Claude session stops now; its conversation is kept.')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
    expect(sent).toEqual([])
  })

  it('T07.09 a run that could not be stopped still archives, with the warning toast (AC 5)', async () => {
    const user = userEvent.setup()
    answer = { changed: [], stopFailures: ["the process wouldn't end"] }
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={() => {}} />
      </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', { name: 'Archive project' }))
    expect(sent).toEqual([{ type: 'project.archive', payload: { id: 'p-1' }, expect: { rev: 4 } }])
    expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Archived Playground, but couldn't stop a Claude run: the process wouldn't end", action: { label: 'Undo' } })
  })

  it('T13.08 header Close is aria-disabled with the wait reason while busy and does nothing (AC 5)', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    let release = () => {}
    hold = new Promise<void>((resolve) => (release = resolve))
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={onClose} />
      </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', { name: 'Archive project' }))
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
        <ArchiveDialog project={project} onClose={onClose} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: 'Close' })).not.toHaveAttribute('aria-disabled')
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(sent).toEqual([])
  })

  it('shows no list for a project with nothing to say', () => {
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('confirming archives expecting the rev, and the toast offers Undo', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <ArchiveDialog project={project} onClose={onClose} />
      </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', { name: 'Archive project' }))
    expect(sent).toEqual([{ type: 'project.archive', payload: { id: 'p-1' }, expect: { rev: 4 } }])
    expect(onClose).toHaveBeenCalled()
    expect(toastStore.getState().current).toMatchObject({ text: 'Archived Playground', action: { label: 'Undo' } })
  })
})

describe('T05.07 ArchivedBanner', () => {
  it('names the archive date and has no session sentence without sessions (AC 5)', () => {
    render(
      <MemoryRouter>
        <ArchivedBanner project={archived} />
      </MemoryRouter>,
    )
    const banner = screen.getByRole('status')
    expect(banner).toHaveTextContent('Archived Oct 10. Hidden from the sidebar, Home and Due dates. Nothing was deleted.')
    expect(banner).not.toHaveTextContent(/stopped|keeps running|paused/)
  })

  it('states the stopped run with its count, and says nothing of a desktop conversation (T18.03)', () => {
    tasks = [
      task({ id: 'a', status: 'waiting', session: { kind: 'background', folder: 'f', prompt: 'p', startedAt: 1, stopped: { by: 'archive', at: 1 } } }),
      task({ id: 'b', status: 'progress', session: { kind: 'app', folder: 'f', prompt: 'p', startedAt: 1, appSessionId: 's-b' } }),
    ]
    render(
      <MemoryRouter>
        <ArchivedBanner project={archived} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('1 background run was stopped; its conversation is kept.')
    expect(screen.getByRole('status')).not.toHaveTextContent(/desktop/i)
  })

  it('T07.09 says a run that is still alive is still running (AC 5)', () => {
    tasks = [task({ id: 'a', status: 'progress', session: { kind: 'background', folder: 'f', prompt: 'p', startedAt: 1, pid: 7 } })]
    render(
      <MemoryRouter>
        <ArchivedBanner project={archived} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('1 background run is still running; it could not be stopped.')
    expect(screen.getByRole('status')).not.toHaveTextContent(/paused|was stopped/)
  })

  it('adds the year when the archive was not this year', () => {
    render(
      <MemoryRouter>
        <ArchivedBanner project={{ ...archived, closedAt: Date.UTC(2025, 9, 17, 12) }} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Archived Oct 17, 2025.')
  })
})
