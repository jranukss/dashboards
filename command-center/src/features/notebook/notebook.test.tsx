import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Notebook } from '../../../shared/model.ts'
import { DEFAULT_SYNC_INSTRUCTIONS, INSTRUCTIONS_MAX } from '../../../shared/notebook.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { ClientsDialog } from './ClientsDialog.tsx'
import { INSTRUCTIONS_SAVED, InstructionsDialog } from './InstructionsDialog.tsx'
import { EMPTY_NOTE, NoteEditor } from './NoteEditor.tsx'

let canSave = true
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))

const notebook = (instructions = ''): Notebook => ({
  id: 'weekly-sync',
  name: 'Weekly sync notes',
  dueWeekday: 2,
  instructions,
  clients: [{ id: 'a', name: 'Acme Corp' }, { id: 'g', name: 'Globex' }, { id: 'x', name: 'Old', removedAt: 1 }],
  entries: [],
})
const clients = notebook().clients.slice(0, 2)
const note = { id: 'n1', text: 'Asked for a call.', clientId: 'a' }

let sent: { type: string; payload: Record<string, unknown>; expect?: Record<string, unknown> }[]
let reply: () => Response
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  canSave = true
  sent = []
  reply = () => json({ rev: 2, changed: [], projects: [], fields: {} })
  toastStore.reset()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body)))
      return reply()
    }),
  )
})

afterEach(() => vi.unstubAllGlobals())

describe('T10.04 saving controls are disabled with the reason while the server is unreachable', () => {
  it('the note editor: Save and Delete', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<NoteEditor note={note} clients={clients} onClose={() => undefined} />)
    await user.selectOptions(screen.getByLabelText('Client'), 'g')
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()

    canSave = false
    rerender(<NoteEditor note={note} clients={clients} onClose={() => undefined} />)
    for (const name of ['Save', 'Delete']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true')
      expect(screen.getByRole('button', { name })).toHaveAttribute('title', CANNOT_SAVE_REASON)
      expect(screen.getByRole('button', { name })).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    }
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(sent).toEqual([])

    canSave = true
    rerender(<NoteEditor note={note} clients={clients} onClose={() => undefined} />)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent).toHaveLength(1))
  })

  it('the Clients dialog: Add, Remove and the names', async () => {
    const user = userEvent.setup()
    canSave = false
    const { rerender } = render(<ClientsDialog notebook={notebook()} onClose={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Add' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: 'Add' })).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(screen.getByRole('button', { name: 'Add' })).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    expect(screen.getByRole('button', { name: 'Remove Globex' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: 'Remove Globex' })).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    expect(screen.getByRole('alert')).toHaveTextContent(CANNOT_SAVE_REASON)
    await user.type(screen.getByLabelText('Add a client'), 'Hooli{Enter}')
    await user.type(screen.getAllByLabelText('Client name')[0]!, 'x{Enter}')
    expect(sent).toEqual([])

    canSave = true
    rerender(<ClientsDialog notebook={notebook()} onClose={() => undefined} />)
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(sent).toMatchObject([{ type: 'notebook.clients.add', payload: { name: 'Hooli' } }]))
  })

  it('the Assistant instructions dialog: Save', async () => {
    const user = userEvent.setup()
    canSave = false
    const { rerender } = render(<InstructionsDialog notebook={notebook('Be brief.')} onClose={() => undefined} />)
    await user.type(screen.getByLabelText('Instructions'), ' More.')
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(sent).toEqual([])

    canSave = true
    rerender(<InstructionsDialog notebook={notebook('Be brief.')} onClose={() => undefined} />)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent).toMatchObject([{ type: 'notebook.instructions', payload: { text: 'Be brief. More.' }, expect: { instructions: 'Be brief.' } }]))
  })
})

describe('T10.04 note editor', () => {
  it('moving a note sends only the client and says where it went', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<NoteEditor note={note} clients={clients} onClose={onClose} />)
    await user.selectOptions(screen.getByLabelText('Client'), 'g')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledWith('moved'))
    expect(sent).toMatchObject([{ type: 'notebook.patchEntry', payload: { id: 'n1', set: { clientId: 'g' } }, expect: { text: 'Asked for a call.', clientId: 'a' } }])
    expect(toastStore.getState().current).toMatchObject({ text: 'Moved to Globex' })
  })

  it('an empty note is not sent (negative), Enter adds a line and Escape cancels', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<NoteEditor note={note} clients={clients} onClose={onClose} />)
    const box = screen.getByLabelText('Note')
    await user.clear(box)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent(EMPTY_NOTE)
    await user.type(box, 'One{Enter}Two')
    expect(box).toHaveValue('One\nTwo')
    expect(sent).toEqual([])
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledWith('kept')
  })

  it('Delete shows "Note deleted" and its Undo restores the note by the pending delete id', async () => {
    const user = userEvent.setup()
    reply = () => json({ rev: 2, changed: [], projects: [], fields: {}, pendingDeleteId: 'p1' })
    render(<NoteEditor note={note} clients={clients} onClose={() => undefined} />)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(toastStore.getState().current?.text).toBe('Note deleted'))
    void toastStore.getState().current!.action!.run()
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ type: 'notebook.undoDeleteEntry', payload: { id: 'p1' } }))
  })
})

describe('T10.04 Clients dialog', () => {
  it('adding "acme corp" when "Acme Corp" exists shows the error and sends nothing (negative)', async () => {
    const user = userEvent.setup()
    render(<ClientsDialog notebook={notebook()} onClose={() => undefined} />)
    await user.type(screen.getByLabelText('Add a client'), 'acme corp{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('acme corp is already in the list.')
    expect(sent).toEqual([])
  })

  it('renaming to a name in the list is refused; removing offers Undo and past notes keep the name', async () => {
    const user = userEvent.setup()
    render(<ClientsDialog notebook={notebook()} onClose={() => undefined} />)
    const first = screen.getAllByLabelText('Client name')[0]!
    await user.clear(first)
    await user.type(first, 'globex{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('globex is already in the list.')
    expect(sent).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Remove Globex' }))
    await waitFor(() => expect(toastStore.getState().current?.text).toBe('Removed Globex. Past notes keep it.'))
    expect(toastStore.getState().current?.action?.label).toBe('Undo')
    expect(sent).toMatchObject([{ type: 'notebook.clients.remove', payload: { id: 'g' } }])
  })

  it('a removed client is not listed', () => {
    render(<ClientsDialog notebook={notebook()} onClose={() => undefined} />)
    expect(screen.getAllByLabelText('Client name').map((i) => (i as HTMLInputElement).value)).toEqual(['Acme Corp', 'Globex'])
  })
})

describe('T10.04 Assistant instructions dialog', () => {
  it('shows the default when none is saved, caps the text and shows the cap', () => {
    render(<InstructionsDialog notebook={notebook()} onClose={() => undefined} />)
    const box = screen.getByLabelText<HTMLTextAreaElement>('Instructions')
    expect(box.value).toBe(DEFAULT_SYNC_INSTRUCTIONS)
    expect(box).toHaveAttribute('maxlength', String(INSTRUCTIONS_MAX))
    expect(screen.getByText(/of 20,000 characters/)).toBeInTheDocument()
  })

  it('Save shows the toast; Reset to default then Save stores "use the default"', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<InstructionsDialog notebook={notebook('Be brief.')} onClose={onClose} />)
    await user.click(screen.getByRole('button', { name: 'Reset to default' }))
    expect(screen.getByLabelText('Instructions')).toHaveValue(DEFAULT_SYNC_INSTRUCTIONS)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(sent).toMatchObject([{ type: 'notebook.instructions', payload: { reset: true }, expect: { instructions: 'Be brief.' } }])
    expect(toastStore.getState().current?.text).toBe(INSTRUCTIONS_SAVED)
  })

  it('a refused save keeps the dialog open and shows why (negative)', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    reply = () => json({ error: 'The instructions are too long.' }, 400)
    render(<InstructionsDialog notebook={notebook('Be brief.')} onClose={onClose} />)
    await user.type(screen.getByLabelText('Instructions'), 'x')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('too long')
    expect(onClose).not.toHaveBeenCalled()
  })
})
