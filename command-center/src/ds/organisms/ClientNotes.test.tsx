import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { ClientNotes } from './ClientNotes'

test('T03.09 ClientNotes is named by the client, notes are a list and Edit is named "Edit note: ‹first words›…"', async () => {
  const onEdit = vi.fn()
  const { container } = render(<ClientNotes client="Acme" notes={[{ text: 'Asked about the invoice for September', date: 'Fri, Oct 16', onEdit }, { text: 'Short' }]} />)
  const card = screen.getByRole('region', { name: 'Acme' })
  expect(within(card).getAllByRole('listitem')).toHaveLength(2)
  expect(within(card).getByText('Fri, Oct 16')).toBeInTheDocument()
  expect(within(card).getByText('2 notes')).toHaveClass('cc-sr')
  const edit = within(card).getByRole('button', { name: 'Edit note: Asked about the invoice…' })
  await userEvent.click(edit)
  expect(onEdit).toHaveBeenCalledOnce()
  expect(within(card).getByRole('button', { name: 'Edit note: Short…' })).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 ClientNotes Edit is reachable by Tab', async () => {
  render(<ClientNotes client="Acme" notes={[{ text: 'First note here', onEdit: () => {} }]} />)
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'Edit note: First note here…' })).toHaveFocus()
})

test('T03.09 ClientNotes with no notes still shows the client and "Nothing this week." (negative: no list, no count)', async () => {
  const { container } = render(<ClientNotes client="Globex" notes={[]} />)
  expect(screen.getByRole('region', { name: 'Globex' })).toBeInTheDocument()
  expect(screen.getByText('Nothing this week.')).toBeInTheDocument()
  expect(screen.queryByRole('list')).toBeNull()
  expect(screen.queryByText(/notes?$/)).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 ClientNotes a single note is counted as "1 note"', () => {
  render(<ClientNotes client="Acme" notes={[{ text: 'Only one' }]} />)
  expect(screen.getByText('1 note')).toBeInTheDocument()
})

test('T03.09 ClientNotes editing swaps one note for the editor and keeps the others', async () => {
  const { container } = render(
    <ClientNotes client="Acme" notes={[{ text: 'First note here' }, { text: 'Second note here' }]} editingIndex={0} editor={<textarea aria-label="Edit note" defaultValue="Draft" />} />,
  )
  expect(screen.getByRole('textbox', { name: 'Edit note' })).toBeInTheDocument()
  expect(screen.queryByText('First note here')).toBeNull()
  expect(screen.queryByRole('button', { name: /Edit note: First/ })).toBeNull()
  expect(screen.getByText('Second note here')).toBeInTheDocument()
  expect(container.querySelector('.cc-notes__item--editing')).not.toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 ClientNotes editingIndex without an editor keeps the text (negative)', () => {
  render(<ClientNotes client="Acme" notes={[{ text: 'First note here' }]} editingIndex={0} />)
  expect(screen.getByText('First note here')).toBeInTheDocument()
})

test('T03.09 ClientNotes read-only has no Edit buttons (negative)', () => {
  render(<ClientNotes client="Acme" readOnly notes={[{ text: 'First note here', onEdit: () => {} }]} />)
  expect(screen.queryByRole('button')).toBeNull()
})

test('T03.09 ClientNotes keeps a long note whole and takes a custom empty text', () => {
  const long = 'word '.repeat(60).trim()
  const { rerender } = render(<ClientNotes client="Acme" notes={[{ text: long }]} />)
  expect(screen.getByText(long)).toBeInTheDocument()
  rerender(<ClientNotes client="Acme" notes={[]} emptyText="No notes yet." />)
  expect(screen.getByText('No notes yet.')).toBeInTheDocument()
})

test('T10.01 ClientNotes label names the section and leaves the heading as the client (TR-017)', () => {
  render(
    <>
      <ClientNotes client="Acme" notes={[{ text: 'Now' }]} />
      <ClientNotes client="Acme" label="Acme, Wed, Oct 7 – Tue, Oct 13" notes={[{ text: 'Then' }]} />
    </>,
  )
  expect(screen.getByRole('region', { name: 'Acme', exact: true })).toBeInTheDocument()
  const past = screen.getByRole('region', { name: 'Acme, Wed, Oct 7 – Tue, Oct 13' })
  expect(within(past).getByRole('heading', { name: 'Acme' })).toBeInTheDocument()
})
