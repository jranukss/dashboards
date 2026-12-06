import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Command } from '../../../shared/commands.ts'
import type { Project } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { FolderCard } from './FolderCard.tsx'
import { ProjectCard } from './ProjectCard.tsx'

const project: Project = { id: 'p-1', name: 'Playground', color: 'cobalt', folder: 'C:\\work\\playground', createdAt: 1, rev: 4 }

let canSave = true
const sent: Command[] = []
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))
vi.mock('../../data/commands.ts', () => ({
  send: vi.fn(async (command: Command) => {
    sent.push(command)
    return { kind: 'ok', result: { changed: [] } }
  }),
}))

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
let calls: string[]

beforeEach(() => {
  canSave = true
  sent.length = 0
  calls = []
  toastStore.reset()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`)
      return url === '/api/folders/check' ? json({ ok: true, path: 'C:\\work\\next' }) : json({ ok: true })
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

describe('Project card', () => {
  it('T05.06 an empty name goes back to the old one and sends nothing (AC 1, negative)', async () => {
    const user = userEvent.setup()
    render(<ProjectCard project={project} />)
    const name = screen.getByRole('textbox', { name: 'Name' })
    await user.clear(name)
    await user.tab()
    expect(name).toHaveValue('Playground')
    expect(sent).toEqual([])
  })

  it('T05.06 Escape puts the old name back; leaving the field then sends nothing', async () => {
    const user = userEvent.setup()
    render(<ProjectCard project={project} />)
    const name = screen.getByRole('textbox', { name: 'Name' })
    await user.type(name, ' 2')
    await user.keyboard('{Escape}')
    expect(name).toHaveValue('Playground')
    await user.tab()
    expect(sent).toEqual([])
  })

  it('T05.06 a new name is saved when the field is left, expecting the old one', async () => {
    const user = userEvent.setup()
    render(<ProjectCard project={project} />)
    await user.clear(screen.getByRole('textbox', { name: 'Name' }))
    await user.type(screen.getByRole('textbox', { name: 'Name' }), '  Playground 2 ')
    await user.tab()
    expect(sent).toEqual([{ type: 'project.patch', payload: { id: 'p-1', set: { name: 'Playground 2' } }, expect: { name: 'Playground' } }])
  })

  it('T05.06 picking a colour saves it; T18.05 Start Claude in Auto mode saves allowCommands and shows the warning (AC 5)', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<ProjectCard project={project} />)
    expect(screen.queryByText('Claude can run commands in this folder without asking.')).toBeNull()
    expect(screen.queryByRole('radio', { name: /Allow commands|Use the default/ })).toBeNull()
    expect(screen.getByRole('checkbox', { name: /^Start Claude in Auto mode/ })).toHaveAccessibleDescription('Claude edits and runs commands without asking, checking each step for risk. Use it only for folders you trust.')
    await user.click(screen.getByRole('radio', { name: /green/i }))
    await user.click(screen.getByRole('checkbox', { name: /^Start Claude in Auto mode/ }))
    expect(sent).toEqual([
      { type: 'project.patch', payload: { id: 'p-1', set: { color: 'green' } }, expect: { color: 'cobalt' } },
      { type: 'project.patch', payload: { id: 'p-1', set: { allowCommands: true } }, expect: { allowCommands: false } },
    ])
    rerender(<ProjectCard project={{ ...project, allowCommands: true }} />)
    expect(screen.getByText('Claude can run commands in this folder without asking.')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /^Start Claude in Auto mode/ })).toBeChecked()
  })
})

describe('saving controls while the server is unreachable', () => {
  it('T05.06 saving controls are disabled with the reason while the server is unreachable, and work again after', async () => {
    const user = userEvent.setup()
    canSave = false
    const both = () => (
      <>
        <FolderCard project={project} onChanged={() => {}} />
        <ProjectCard project={project} />
      </>
    )
    const { rerender } = render(both())
    const swatches = screen.getAllByRole('radio').filter((r) => r.classList.contains('cc-swatch'))
    expect(swatches.map((r) => r.getAttribute('aria-label'))).toEqual(['Cobalt', 'Violet', 'Green', 'Amber', 'Rose', 'Teal'])
    const toggle = screen.getByRole('checkbox', { name: /^Start Claude in Auto mode/ })
    const saving = [screen.getByRole('button', { name: 'Change folder' }), screen.getByRole('textbox', { name: 'Name' }), ...swatches, toggle]
    const change = screen.getByRole('button', { name: 'Change folder' })
    expect(change).toHaveAttribute('aria-disabled', 'true')
    expect(change).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    for (const control of saving.filter((c) => c !== change)) expect(control).toBeDisabled()
    // The control's own title is the reason; a swatch is still named by its colour (QA05.06-01).
    for (const control of [screen.getByRole('button', { name: 'Change folder' }), screen.getByRole('textbox', { name: 'Name' }), ...swatches]) expect(control).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(toggle.closest('[title]')).toHaveAttribute('title', CANNOT_SAVE_REASON)
    await user.click(screen.getByRole('checkbox', { name: /^Start Claude in Auto mode/ }))
    expect(sent).toEqual([])
    expect(calls).toEqual([])

    canSave = true
    rerender(both())
    for (const control of saving) expect(control).toBeEnabled()
    expect(swatches.map((r) => r.getAttribute('title'))).toEqual(['Cobalt', 'Violet', 'Green', 'Amber', 'Rose', 'Teal'])
    await user.click(screen.getByRole('checkbox', { name: /^Start Claude in Auto mode/ }))
    expect(sent).toHaveLength(1)
  })

  it('T05.06 Use this folder is disabled with the reason when the server goes away while the form is open', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<FolderCard project={project} onChanged={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Change folder' }))
    canSave = false
    rerender(<FolderCard project={project} onChanged={() => {}} />)
    const apply = screen.getByRole('button', { name: 'Use this folder' })
    expect(apply).toHaveAttribute('aria-disabled', 'true')
    expect(apply).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(apply).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    expect(calls).toEqual([])
  })
})

describe('Folder card', () => {
  it('T05.06 Change folder checks the folder, then sends project.changeFolder with the canonical path and the rev', async () => {
    const user = userEvent.setup()
    const changed = vi.fn()
    render(<FolderCard project={project} onChanged={changed} />)
    await user.click(screen.getByRole('button', { name: 'Change folder' }))
    const field = screen.getByRole('textbox', { name: /New folder/ })
    await waitFor(() => expect(field).toHaveFocus())
    await user.clear(field)
    await user.type(field, 'c:/work/next{Enter}')
    await waitFor(() => expect(changed).toHaveBeenCalled())
    expect(sent).toEqual([{ type: 'project.changeFolder', payload: { id: 'p-1', folder: 'C:\\work\\next' }, expect: { rev: 4 } }])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Change folder' })).toHaveFocus())
  })

  it('T05.06 a folder another project uses is refused before anything is sent (negative)', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockImplementation(async () => json({ ok: true, path: 'C:\\work\\other', usedBy: { id: 'p-2', name: 'Other', archived: false } }))
    render(<FolderCard project={project} onChanged={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Change folder' }))
    await user.click(screen.getByRole('button', { name: 'Use this folder' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Other already uses this folder.')
    expect(sent).toEqual([])
  })

  it('T05.06 Escape closes the form and keeps the folder', async () => {
    const user = userEvent.setup()
    render(<FolderCard project={project} onChanged={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Change folder' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByTestId('project-folder')).toHaveTextContent('C:\\work\\playground')
  })

  it('T05.06 Copy path puts the folder on the clipboard and toasts "Copied path"; Open folder asks the server', async () => {
    const user = userEvent.setup()
    render(<FolderCard project={project} onChanged={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Copy path' }))
    expect(await navigator.clipboard.readText()).toBe('C:\\work\\playground')
    expect(toastStore.getState().current).toMatchObject({ tone: 'success', text: 'Copied path' })
    await user.click(screen.getByRole('button', { name: 'Open folder' }))
    expect(calls).toEqual(['POST /api/open'])
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toEqual({ target: 'folder', projectId: 'p-1' })
  })
})
