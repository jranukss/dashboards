import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { ClaudeMdCard } from './ClaudeMdCard.tsx'
import { CLAUDE_MD_TEMPLATE } from './template.ts'

let canSave = true
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))

type Disk = { exists: boolean; folderMissing?: boolean; text?: string; eol?: string; mtime?: number; readError?: string }
let disk: Disk
let puts: Array<{ text: string; expectMtime?: number }>
let putReply: () => Response | Promise<Response>
let gets: number

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  canSave = true
  disk = { exists: true, text: 'one\ntwo\n', eol: 'crlf', mtime: 100 }
  puts = []
  gets = 0
  putReply = () => json({ ok: true, mtime: 200 })
  toastStore.reset()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        puts.push(JSON.parse(String(init.body)))
        return putReply()
      }
      gets++
      return json({ folderMissing: false, ...disk })
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

function open(onWritten = vi.fn(), onDirtyChange = vi.fn()) {
  const view = render(<ClaudeMdCard projectId="p-1" onWritten={onWritten} onDirtyChange={onDirtyChange} />)
  return { ...view, onWritten, onDirtyChange, user: userEvent.setup() }
}

const editor = () => screen.findByRole('textbox', { name: 'CLAUDE.md' })
const save = () => screen.getByRole('button', { name: 'Save' })
const discard = () => screen.getByRole('button', { name: 'Discard' })
const shownToast = () => toastStore.getState()

describe('T05.05 ClaudeMdCard', () => {
  it('reads the file, shows it in the editor and keeps Save and Discard disabled until a change (AC 2)', async () => {
    const { user } = open()
    expect(screen.getByText('Reading CLAUDE.md…')).toBeInTheDocument()
    const box = await editor()
    expect(box).toHaveValue('one\ntwo\n')
    expect(save()).toBeDisabled()
    expect(discard()).toBeDisabled()
    expect(screen.getByText('Ctrl S')).toBeInTheDocument()
    expect(screen.getByText(/Changes apply to the next conversation/)).toBeInTheDocument()
    expect(screen.queryByText('Unsaved changes')).toBeNull()
    await user.type(box, 'x')
    expect(save()).toBeEnabled()
    expect(discard()).toBeEnabled()
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
  })

  it('Save sends the LF text with the mtime it read, toasts, refreshes the folder facts and disables Save again with focus kept in the editor (AC 2, AC 8)', async () => {
    const { user, onWritten, onDirtyChange } = open()
    const box = await editor()
    await user.type(box, 'three')
    expect(onDirtyChange).toHaveBeenLastCalledWith(true)
    await user.click(save())
    await waitFor(() => expect(puts).toEqual([{ text: 'one\ntwo\nthree', expectMtime: 100 }]))
    await waitFor(() => expect(save()).toBeDisabled())
    expect(shownToast().current).toMatchObject({ text: 'Saved CLAUDE.md', tone: 'success' })
    expect(onWritten).toHaveBeenCalledTimes(1)
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
    expect(box).toHaveFocus()
    // The next save uses the mtime the first one answered.
    await user.type(box, '!')
    await user.click(save())
    await waitFor(() => expect(puts[1]).toEqual({ text: 'one\ntwo\nthree!', expectMtime: 200 }))
  })

  it('Ctrl+S saves from the editor and nowhere else (AC 2)', async () => {
    const { user } = open()
    const box = await editor()
    await user.type(box, 'x')
    await user.click(document.body)
    await user.keyboard('{Control>}s{/Control}')
    expect(puts).toEqual([])
    await user.click(box)
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(puts).toHaveLength(1))
  })

  it('Discard puts the disk text back and keeps focus in the editor', async () => {
    const { user } = open()
    const box = await editor()
    await user.type(box, 'x')
    await user.click(discard())
    expect(box).toHaveValue('one\ntwo\n')
    expect(box).toHaveFocus()
    expect(puts).toEqual([])
  })

  it('a missing file shows the EmptyState; Create CLAUDE.md shows the template and writes nothing until Save (AC 1)', async () => {
    disk = { exists: false }
    putReply = () => json({ ok: true, mtime: 300 })
    const { user, onWritten } = open()
    expect(await screen.findByRole('heading', { name: 'This folder has no CLAUDE.md yet' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create CLAUDE.md' }))
    const box = await editor()
    expect(box).toHaveValue(CLAUDE_MD_TEMPLATE)
    expect(CLAUDE_MD_TEMPLATE).toMatch(/## About[\s\S]*## How to work here[\s\S]*## Don't/)
    expect(box).toHaveFocus()
    expect(puts).toEqual([])
    expect(save()).toBeEnabled()
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(puts).toEqual([{ text: CLAUDE_MD_TEMPLATE }]))
    await waitFor(() => expect(shownToast().current).toMatchObject({ text: 'Created CLAUDE.md in the project folder' }))
    expect(onWritten).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(save()).toBeDisabled())
  })

  it('Discard on a new file goes back to the EmptyState with focus on Create CLAUDE.md, writing nothing', async () => {
    disk = { exists: false }
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Create CLAUDE.md' }))
    await editor()
    await user.click(discard())
    expect(await screen.findByRole('heading', { name: 'This folder has no CLAUDE.md yet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create CLAUDE.md' })).toHaveFocus()
    expect(puts).toEqual([])
  })

  it('saving controls are disabled with the reason while the server is unreachable, and nothing is sent; they work again when it is back (AC 7)', async () => {
    const { user, rerender } = open()
    const box = await editor()
    await user.type(box, 'x')
    canSave = false
    rerender(<ClaudeMdCard projectId="p-1" onWritten={() => {}} onDirtyChange={() => {}} />)
    expect(save()).toHaveAttribute('aria-disabled', 'true')
    expect(save()).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(save()).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(save())
    await user.click(box)
    await user.keyboard('{Control>}s{/Control}')
    expect(puts).toEqual([])
    canSave = true
    rerender(<ClaudeMdCard projectId="p-1" onWritten={() => {}} onDirtyChange={() => {}} />)
    expect(save()).toBeEnabled()
    expect(save()).not.toHaveAttribute('title')
    await user.click(save())
    await waitFor(() => expect(puts).toHaveLength(1))
  })

  it('Create CLAUDE.md only opens the template, so it stays enabled while the server is unreachable; its Save is the control that writes (AC 7)', async () => {
    disk = { exists: false }
    canSave = false
    const { user } = open()
    const create = await screen.findByRole('button', { name: 'Create CLAUDE.md' })
    expect(create).toBeEnabled()
    await user.click(create)
    await editor()
    expect(save()).toHaveAttribute('aria-disabled', 'true')
    expect(save()).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(save()).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    expect(puts).toEqual([])
  })

  it('a file changed on disk opens the conflict dialog and Cancel keeps both texts (AC 3, negative)', async () => {
    putReply = () => json({ error: 'CLAUDE.md changed on disk.', diskText: 'from elsewhere\n', mtime: 150 }, 409)
    const { user } = open()
    const box = await editor()
    await user.type(box, 'mine')
    await user.click(save())
    const dialog = await screen.findByRole('alertdialog', { name: 'CLAUDE.md changed on disk' })
    expect(within(dialog).getByRole('button', { name: 'Overwrite' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Load the disk version' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(box).toHaveValue('one\ntwo\nmine')
    expect(puts).toHaveLength(1)
    expect(save()).toHaveFocus()
    expect(shownToast().current).toBeNull()
  })

  it('Load the disk version replaces the editor text without writing, and the next save uses the disk mtime', async () => {
    putReply = () => json({ error: 'CLAUDE.md changed on disk.', diskText: 'from elsewhere\n', mtime: 150 }, 409)
    const { user } = open()
    const box = await editor()
    await user.type(box, 'mine')
    await user.click(save())
    await user.click(await screen.findByRole('button', { name: 'Load the disk version' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(box).toHaveValue('from elsewhere\n')
    expect(box).toHaveFocus()
    expect(save()).toBeDisabled()
    expect(puts).toHaveLength(1)
    putReply = () => json({ ok: true, mtime: 160 })
    await user.type(box, 'x')
    await user.click(save())
    await waitFor(() => expect(puts[1]).toEqual({ text: 'from elsewhere\nx', expectMtime: 150 }))
  })

  it('Overwrite writes with the disk mtime the 409 carried, then toasts Saved CLAUDE.md', async () => {
    let calls = 0
    putReply = () => (calls++ === 0 ? json({ error: 'changed', diskText: 'from elsewhere\n', mtime: 150 }, 409) : json({ ok: true, mtime: 175 }))
    const { user } = open()
    await user.type(await editor(), 'mine')
    await user.click(save())
    await user.click(await screen.findByRole('button', { name: 'Overwrite' }))
    await waitFor(() => expect(puts[1]).toEqual({ text: 'one\ntwo\nmine', expectMtime: 150 }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(shownToast().current).toMatchObject({ text: 'Saved CLAUDE.md' })
    expect(screen.getByRole('textbox', { name: 'CLAUDE.md' })).toHaveFocus()
  })

  it('Overwrite is disabled with the reason while the server is unreachable (AC 7)', async () => {
    putReply = () => json({ error: 'changed', diskText: 'x', mtime: 150 }, 409)
    const { user, rerender } = open()
    await user.type(await editor(), 'mine')
    await user.click(save())
    const overwrite = await screen.findByRole('button', { name: 'Overwrite' })
    canSave = false
    rerender(<ClaudeMdCard projectId="p-1" onWritten={() => {}} onDirtyChange={() => {}} />)
    expect(overwrite).toHaveAttribute('aria-disabled', 'true')
    expect(overwrite).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(overwrite).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(overwrite)
    expect(puts).toHaveLength(1)
  })

  it('a create that finds a file now there opens the same dialog; Load the disk version turns it into an edit', async () => {
    disk = { exists: false }
    putReply = () => json({ error: 'The folder already has a CLAUDE.md.', diskText: 'appeared\n', mtime: 400 }, 409)
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Create CLAUDE.md' }))
    await user.click(save())
    await user.click(await screen.findByRole('button', { name: 'Load the disk version' }))
    expect(await editor()).toHaveValue('appeared\n')
    expect(puts).toHaveLength(1)
    putReply = () => json({ ok: true, mtime: 410 })
    await user.type(await editor(), 'x')
    await user.click(save())
    await waitFor(() => expect(puts[1]).toEqual({ text: 'appeared\nx', expectMtime: 400 }))
  })

  it('a failed write shows the reason under the heading and keeps the text (negative)', async () => {
    putReply = () => json({ error: "Couldn't write the file (EPERM)." }, 500)
    const { user, onWritten } = open()
    const box = await editor()
    await user.type(box, 'mine')
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't write the file (EPERM).")
    expect(box).toHaveValue('one\ntwo\nmine')
    expect(save()).toBeEnabled()
    expect(onWritten).not.toHaveBeenCalled()
  })

  it('a folder that fails resolveFolder shows its reason (AC 6, negative)', async () => {
    putReply = () => json({ error: "The project's folder can't be used.", reason: 'missing' }, 422)
    const { user } = open()
    await user.type(await editor(), 'mine')
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent("That folder isn't on this machine")
  })

  it('a file that cannot be read shows the reason and no editor (negative)', async () => {
    disk = { exists: true, readError: 'This CLAUDE.md is over 1 MB, too large to edit here.' }
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('This CLAUDE.md is over 1 MB, too large to edit here.')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })

  it('a missing folder shows why and offers no Create CLAUDE.md (BUG-040)', async () => {
    disk = { exists: false, folderMissing: true }
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent("This project's folder isn't on this machine any more.")
    expect(screen.queryByRole('button', { name: 'Create CLAUDE.md' })).toBeNull()
  })

  it('the server not answering shows an error, not a stuck "Reading CLAUDE.md…" (negative)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 500)))
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't read CLAUDE.md")
    expect(screen.queryByText('Reading CLAUDE.md…')).toBeNull()
  })

  it('does not read again on its own: a window focus leaves the opened text and mtime alone', async () => {
    const { user } = open()
    const box = await editor()
    await user.type(box, 'x')
    window.dispatchEvent(new Event('focus'))
    expect(gets).toBe(1)
    expect(box).toHaveValue('one\ntwo\nx')
  })
})
