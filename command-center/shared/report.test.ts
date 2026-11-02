import { describe, expect, test } from 'vitest'
import type { Notebook, NotebookEntry } from './model.ts'
import { weekReport } from './report.ts'

const entry = (id: string, clientId: string, text: string, at: number, cycle = '2026-10-20'): NotebookEntry => ({ id, clientId, text, raw: text, at, cycle })
const notebook = (entries: NotebookEntry[]): Notebook => ({
  id: 'weekly-sync',
  name: 'Weekly sync notes',
  dueWeekday: 2,
  instructions: '',
  clients: [
    { id: 'c-acme', name: 'Acme Corp' },
    { id: 'c-globex', name: 'Globex' },
    { id: 'c-initech', name: 'Initech' },
    { id: 'c-hooli', name: 'Hooli Old', removedAt: 1 },
  ],
  entries,
})

describe('weekReport', () => {
  test('T10.05 Acme with one note and Globex with two give names and bullets only', () => {
    const nb = notebook([entry('3', 'c-globex', 'Note 3', 30), entry('1', 'c-acme', 'Note 1', 10), entry('2', 'c-globex', 'Note 2', 20)])
    expect(weekReport(nb, '2026-10-20')).toBe('Acme Corp\n- Note 1\nGlobex\n- Note 2\n- Note 3')
  })

  test('T10.05 a client without notes that week is left out, and so are titles, dates and formatting', () => {
    const text = weekReport(notebook([entry('1', 'c-acme', 'Signed the renewal.', 10)]), '2026-10-20')
    expect(text).toBe('Acme Corp\n- Signed the renewal.')
    expect(text).not.toMatch(/Globex|Initech/)
    expect(text).not.toMatch(/^#|\*\*|\d{4}-\d{2}|\n\n/m)
  })

  test('T10.05 only the asked week is copied; a removed client with notes keeps its place', () => {
    const nb = notebook([entry('1', 'c-acme', 'This week', 10), entry('2', 'c-initech', 'Last week', 5, '2026-10-13'), entry('3', 'c-hooli', 'Closed', 4, '2026-10-13')])
    expect(weekReport(nb, '2026-10-13')).toBe('Initech\n- Last week\nHooli Old\n- Closed')
    expect(weekReport(nb, '2026-10-06')).toBe('')
    expect(weekReport(undefined, '2026-10-20')).toBe('')
  })

  test('T10.05 a note with line breaks stays one bullet and blank lines are dropped', () => {
    const nb = notebook([entry('1', 'c-globex', 'Renewal moves to Q3.\r\n\r\n  Second line  \n', 10)])
    expect(weekReport(nb, '2026-10-20')).toBe('Globex\n- Renewal moves to Q3.\n  Second line')
  })
})
