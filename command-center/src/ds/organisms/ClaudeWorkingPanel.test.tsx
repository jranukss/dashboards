import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { ClaudeWorkingPanel, type ClaudeWorkingItem } from './ClaudeWorkingPanel'

const row = (n: number, extra: Partial<ClaudeWorkingItem> = {}): ClaudeWorkingItem => ({ id: `w${n}`, title: `Task ${n}`, project: 'Acme', color: 'teal', running: '6 min', ...extra })

test('T03.09 ClaudeWorkingPanel rows are links named "‹title›, ‹project› · running N min"', async () => {
  const { container } = render(<ClaudeWorkingPanel items={[row(1, { href: '/p/acme/t/1' }), row(2, { href: '/p/acme/t/2' })]} />)
  const panel = screen.getByRole('region', { name: 'Claude is working on' })
  expect(within(panel).getAllByRole('listitem')).toHaveLength(2)
  const link = within(panel).getByRole('link', { name: 'Task 1, Acme · running 6 min' })
  expect(link).toHaveAttribute('href', '/p/acme/t/1')
  expect(screen.getByText('2 sessions')).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 ClaudeWorkingPanel without href the row is a button that calls onOpen', async () => {
  const onOpen = vi.fn()
  render(<ClaudeWorkingPanel items={[row(1, { onOpen })]} />)
  await userEvent.click(screen.getByRole('button', { name: 'Task 1, Acme · running 6 min' }))
  expect(onOpen).toHaveBeenCalledOnce()
  expect(screen.queryByRole('link')).toBeNull()
})

test('T03.09 ClaudeWorkingPanel a general task reads "General task · replying"', () => {
  render(<ClaudeWorkingPanel items={[{ id: 'g', title: 'Plan the week', activity: 'replying', onOpen: () => {} }]} />)
  expect(screen.getByRole('button', { name: 'Plan the week, General task · replying' })).toBeInTheDocument()
  expect(screen.getByText('1 session')).toBeInTheDocument()
})

test('T03.09 ClaudeWorkingPanel empty stays visible with its message (negative: no list)', async () => {
  const { container } = render(<ClaudeWorkingPanel items={[]} />)
  expect(screen.getByRole('region', { name: 'Claude is working on' })).toBeInTheDocument()
  expect(screen.getByText("Claude isn't working on anything right now.")).toBeInTheDocument()
  expect(screen.queryByRole('list')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 ClaudeWorkingPanel shows five and "Show 2 more" expands to all seven', async () => {
  const onShowAll = vi.fn()
  const items = Array.from({ length: 7 }, (_, i) => row(i + 1, { onOpen: () => {} }))
  const { rerender } = render(<ClaudeWorkingPanel items={items} onShowAll={onShowAll} />)
  expect(screen.getAllByRole('listitem')).toHaveLength(5)
  await userEvent.click(screen.getByRole('button', { name: 'Show 2 more' }))
  expect(onShowAll).toHaveBeenCalledOnce()
  rerender(<ClaudeWorkingPanel items={items} showAll />)
  expect(screen.getAllByRole('listitem')).toHaveLength(7)
})

test('T03.09 ClaudeWorkingPanel changes are not announced and loading is busy (negative)', () => {
  const { container } = render(<ClaudeWorkingPanel items={[]} loading />)
  expect(container.querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull()
  expect(screen.getByRole('region', { name: 'Claude is working on' })).toHaveAttribute('aria-busy', 'true')
  expect(container.querySelector('.cc-skel')).not.toBeNull()
})

test('T03.09 ClaudeWorkingPanel takes a custom title', () => {
  render(<ClaudeWorkingPanel items={[]} title="Running now" />)
  expect(screen.getByRole('region', { name: 'Running now' })).toBeInTheDocument()
})
