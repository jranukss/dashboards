import { afterEach, describe, expect, it } from 'vitest'
import { INSTRUCTIONS_MAX } from '../../../shared/notebook.ts'
import type { CommandConflict, CommandResult } from '../../../shared/commands.ts'
import type { Notebook, NotebookEntry, Store as StoreData } from '../../../shared/model.ts'
import type { StoreBackend } from '../backend.ts'
import { emptyStore, openStore } from '../store.ts'
import type { Store } from '../store.ts'
import { runCommand } from './index.ts'

const NOW = 1_760_000_000_000

const opened: Store[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((s) => s.close()))
})

const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })

const entry = (id: string, clientId: string, text = id): NotebookEntry => ({ id, clientId, text, raw: `raw ${text}`, at: 5, cycle: '2026-10-20' })

const notebook = (fields: Partial<Notebook> = {}): Notebook => ({
  id: 'weekly-sync',
  name: 'Weekly sync notes',
  dueWeekday: 2,
  clients: [{ id: 'c-acme', name: 'Acme' }, { id: 'c-globex', name: 'Globex' }],
  instructions: 'Be brief.',
  entries: [entry('e-1', 'c-acme'), entry('e-2', 'c-globex')],
  ...fields,
})

async function setup(nb: Notebook | null = notebook()) {
  const store = await openStore(memory({ ...emptyStore(), notebooks: nb ? [nb] : [] }))
  opened.push(store)
  const run = (type: string, payload: unknown, expectations?: unknown) => runCommand(store, { type, payload, expect: expectations }, NOW)
  const book = () => store.get().notebooks[0]
  return { store, run, book }
}

const ok = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status, JSON.stringify(outcome.body)).toBe(200)
  return outcome.body as CommandResult
}

const conflict = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status).toBe(409)
  return outcome.body as CommandConflict
}

const refused = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status).toBe(400)
  return (outcome.body as { error: string }).error
}

describe('notebook.clients.add (AC 5)', () => {
  it('adds a client at the end of the list', async () => {
    const { run, book } = await setup()
    const result = ok(run('notebook.clients.add', { name: ' Initech ' }))
    expect(book().clients.map((c) => c.name)).toEqual(['Acme', 'Globex', 'Initech'])
    expect(result.fields.notebooks).toEqual([book()])
  })

  it('refuses a name already in the list, ignoring case (negative)', async () => {
    const { run, book } = await setup()
    expect(refused(run('notebook.clients.add', { name: 'acme' }))).toBe('acme is already in the list.')
    expect(refused(run('notebook.clients.add', { name: 'ACME' }))).toBe('ACME is already in the list.')
    expect(book().clients).toHaveLength(2)
  })

  it('refuses an empty or very long name (negative)', async () => {
    const { run, book } = await setup()
    expect(refused(run('notebook.clients.add', { name: '  ' }))).toMatch(/name/)
    expect(refused(run('notebook.clients.add', { name: 'x'.repeat(61) }))).toMatch(/name/)
    expect(refused(run('notebook.clients.add', { name: 4 }))).toMatch(/name/)
    expect(book().clients).toHaveLength(2)
  })

  it('creates the notebook on first use, since a new store has none', async () => {
    const { run, store } = await setup(null)
    ok(run('notebook.clients.add', { name: 'Acme' }))
    expect(store.get().notebooks).toMatchObject([{ id: 'weekly-sync', name: 'Weekly sync notes', dueWeekday: 2, instructions: '', entries: [], clients: [{ name: 'Acme' }] }])
  })

  it('brings a removed client of the same name back at the end, keeping its id and notes', async () => {
    const { run, book } = await setup(notebook({ clients: [{ id: 'c-acme', name: 'Acme', removedAt: 9 }, { id: 'c-globex', name: 'Globex' }] }))
    ok(run('notebook.clients.add', { name: 'acme' }))
    expect(book().clients).toEqual([{ id: 'c-globex', name: 'Globex' }, { id: 'c-acme', name: 'acme' }])
    expect(book().entries[0].clientId).toBe('c-acme')
  })
})

describe('notebook.clients.rename, remove and undoRemove', () => {
  it('renames, refusing a duplicate and a stale name', async () => {
    const { run, book } = await setup()
    ok(run('notebook.clients.rename', { id: 'c-acme', name: 'Acme Corp' }, { name: 'Acme' }))
    expect(book().clients[0].name).toBe('Acme Corp')
    expect(refused(run('notebook.clients.rename', { id: 'c-acme', name: 'GLOBEX' }, { name: 'Acme Corp' }))).toBe('GLOBEX is already in the list.')
    expect(conflict(run('notebook.clients.rename', { id: 'c-acme', name: 'X' }, { name: 'Acme' })).fields).toEqual({ notebooks: [book()] })
    ok(run('notebook.clients.rename', { id: 'c-acme', name: 'ACME CORP' }, { name: 'Acme Corp' }))
  })

  it('removes with removedAt, keeps the notes, and undoes', async () => {
    const { run, book } = await setup()
    ok(run('notebook.clients.remove', { id: 'c-acme' }))
    expect(book().clients[0]).toEqual({ id: 'c-acme', name: 'Acme', removedAt: NOW })
    expect(book().entries).toHaveLength(2)
    expect(conflict(run('notebook.clients.remove', { id: 'c-acme' })).fields).toBeDefined()
    ok(run('notebook.clients.undoRemove', { id: 'c-acme' }))
    expect(book().clients[0]).toEqual({ id: 'c-acme', name: 'Acme' })
    expect(conflict(run('notebook.clients.undoRemove', { id: 'c-acme' })).current).toEqual([])
  })

  it('answers 409 for Undo once the name was added again (it brought the client back)', async () => {
    const { run, book } = await setup()
    ok(run('notebook.clients.remove', { id: 'c-acme' }))
    ok(run('notebook.clients.add', { name: 'Acme' }))
    expect(conflict(run('notebook.clients.undoRemove', { id: 'c-acme' })).fields).toEqual({ notebooks: [book()] })
    expect(book().clients.filter((c) => c.name === 'Acme')).toHaveLength(1)
  })

  it('refuses Undo when another client was renamed to the name meanwhile (negative)', async () => {
    const { run, book } = await setup()
    ok(run('notebook.clients.remove', { id: 'c-acme' }))
    ok(run('notebook.clients.rename', { id: 'c-globex', name: 'Acme' }, { name: 'Globex' }))
    expect(refused(run('notebook.clients.undoRemove', { id: 'c-acme' }))).toBe('Acme is already in the list.')
    expect(book().clients[0].removedAt).toBe(NOW)
  })

  it('answers 409 for a client that is gone', async () => {
    const { run } = await setup()
    expect(conflict(run('notebook.clients.remove', { id: 'nope' })).fields).toBeDefined()
  })
})

describe('notebook.patchEntry', () => {
  it('edits the text and keeps the words first typed', async () => {
    const { run, book } = await setup()
    ok(run('notebook.patchEntry', { id: 'e-1', set: { text: ' Better wording ' } }, { text: 'e-1' }))
    expect(book().entries[0]).toMatchObject({ text: 'Better wording', raw: 'raw e-1' })
  })

  it('moves a note to another client', async () => {
    const { run, book } = await setup()
    ok(run('notebook.patchEntry', { id: 'e-1', set: { clientId: 'c-globex' } }, { clientId: 'c-acme' }))
    expect(book().entries[0].clientId).toBe('c-globex')
  })

  it('answers 409 with the notebook for a stale expectation and refuses bad input (negative)', async () => {
    const { run, book } = await setup(notebook({ clients: [{ id: 'c-acme', name: 'Acme' }, { id: 'c-old', name: 'Old', removedAt: 3 }] }))
    expect(conflict(run('notebook.patchEntry', { id: 'e-1', set: { text: 'x' } }, { text: 'other' })).fields).toEqual({ notebooks: [book()] })
    expect(refused(run('notebook.patchEntry', { id: 'e-1', set: { text: '  ' } }, { text: 'e-1' }))).toMatch(/empty/)
    expect(refused(run('notebook.patchEntry', { id: 'e-1', set: { clientId: 'nope' } }, { clientId: 'c-acme' }))).toMatch(/not in the list/)
    expect(refused(run('notebook.patchEntry', { id: 'e-1', set: { clientId: 'c-old' } }, { clientId: 'c-acme' }))).toBe('Old was removed.')
    expect(refused(run('notebook.patchEntry', { id: 'e-1', set: { raw: 'x' } }, { raw: 'y' }))).toMatch(/can't be changed/)
    expect(refused(run('notebook.patchEntry', { id: 'e-1', set: { text: 'x' } }, {}))).toMatch(/expected/)
    expect(book().entries[0].text).toBe('e-1')
  })
})

describe('notebook.deleteEntry and undoDeleteEntry', () => {
  it('deletes, undoes to the same client and wording, and refuses Undo after finalize', async () => {
    const { run, book, store } = await setup()
    const { pendingDeleteId } = ok(run('notebook.deleteEntry', { id: 'e-1' }))
    expect(book().entries.map((e) => e.id)).toEqual(['e-2'])
    expect(store.get().pendingDeletes).toMatchObject([{ id: pendingDeleteId, kind: 'entry', recordId: 'e-1' }])

    ok(run('notebook.undoDeleteEntry', { id: pendingDeleteId }))
    expect(book().entries.find((e) => e.id === 'e-1')).toEqual(entry('e-1', 'c-acme'))
    expect(store.get().pendingDeletes).toEqual([])

    const again = ok(run('notebook.deleteEntry', { id: 'e-1' })).pendingDeleteId
    ok(run('pendingDelete.finalize', { id: again }))
    expect(conflict(run('notebook.undoDeleteEntry', { id: again })).fields).toBeDefined()
    expect(book().entries.map((e) => e.id)).toEqual(['e-2'])
  })

  it('answers 409 for a note that is gone (negative)', async () => {
    const { run } = await setup()
    expect(conflict(run('notebook.deleteEntry', { id: 'nope' })).fields).toBeDefined()
  })
})

describe('notebook.instructions', () => {
  it('sets the instructions and resets them to empty, which means the default', async () => {
    const { run, book } = await setup()
    ok(run('notebook.instructions', { text: 'New rules' }, { instructions: 'Be brief.' }))
    expect(book().instructions).toBe('New rules')
    ok(run('notebook.instructions', { reset: true }, { instructions: 'New rules' }))
    expect(book().instructions).toBe('')
  })

  it('T10.04 keeps the instructions under the command-line budget: the longest text is saved, one more character is refused (BUG-049)', async () => {
    const { run, book } = await setup()
    ok(run('notebook.instructions', { text: 'X'.repeat(INSTRUCTIONS_MAX) }, { instructions: 'Be brief.' }))
    expect(book().instructions).toHaveLength(INSTRUCTIONS_MAX)
    expect(refused(run('notebook.instructions', { text: 'X'.repeat(INSTRUCTIONS_MAX + 1) }, { instructions: 'X'.repeat(INSTRUCTIONS_MAX) }))).toMatch(/too long.*20,000/)
    expect(book().instructions).toHaveLength(INSTRUCTIONS_MAX)
  })

  it('answers 409 for stale instructions and refuses a missing text (negative)', async () => {
    const { run, book } = await setup()
    expect(conflict(run('notebook.instructions', { text: 'x' }, { instructions: 'old' })).fields).toEqual({ notebooks: [book()] })
    expect(refused(run('notebook.instructions', { text: 3 }, { instructions: 'Be brief.' }))).toMatch(/text/)
    expect(refused(run('notebook.instructions', { text: 'x' }, {}))).toMatch(/expected/)
    expect(book().instructions).toBe('Be brief.')
  })
})
