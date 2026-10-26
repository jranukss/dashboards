import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { AgendaPanel } from './AgendaPanel'

const meetings = [
  { next: true, time: '14:30', end: '15:00', startsIn: 'in 25 min', title: 'Acme weekly sync', joinUrl: 'https://meet.example.com/a' },
  { time: '16:00', title: 'Design review' },
]

test('T03.09 AgendaPanel is a section named by its heading, with the next meeting then the list', async () => {
  const { container } = render(<AgendaPanel meetings={meetings} source="Updated 14:02 · Google Calendar" />)
  const panel = screen.getByRole('region', { name: 'Rest of today' })
  expect(within(panel).getByRole('heading', { level: 2, name: 'Rest of today' })).toBeInTheDocument()
  expect(within(panel).getByRole('link', { name: 'Join Acme weekly sync' })).toBeInTheDocument()
  expect(within(panel).getByText('Design review')).toBeInTheDocument()
  expect(screen.getByText('Updated 14:02 · Google Calendar')).toHaveAttribute('aria-live', 'polite')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 AgendaPanel Refresh is named "Refresh calendar" and calls onRefresh', async () => {
  const onRefresh = vi.fn()
  render(<AgendaPanel meetings={meetings} onRefresh={onRefresh} />)
  await userEvent.click(screen.getByRole('button', { name: 'Refresh calendar' }))
  expect(onRefresh).toHaveBeenCalledOnce()
})

test('T03.09 AgendaPanel while refreshing is busy and the button does nothing (negative)', async () => {
  const onRefresh = vi.fn()
  render(<AgendaPanel meetings={meetings} refreshing onRefresh={onRefresh} />)
  expect(screen.getByRole('button', { name: 'Refresh calendar' })).toHaveAttribute('aria-busy', 'true')
  expect(screen.getByRole('region', { name: 'Rest of today' })).toHaveAttribute('aria-busy', 'true')
  await userEvent.click(screen.getByRole('button', { name: 'Refresh calendar' }))
  expect(onRefresh).not.toHaveBeenCalled()
  // The list stays: refreshing never blocks it.
  expect(screen.getByText('Design review')).toBeInTheDocument()
})

test.each([
  ['ok', 'No more meetings today.'],
  ['unavailable', 'Calendar unavailable right now.'],
  ['disconnected', 'Connect Google Calendar to your claude.ai account to see meetings here.'],
] as const)('T03.09 AgendaPanel with no meetings and state %s says "%s"', async (state, text) => {
  const { container } = render(<AgendaPanel meetings={[]} state={state} />)
  expect(screen.getByText(text)).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 AgendaPanel stale shows the alert icon on the source line only when stale', () => {
  const { container, rerender } = render(<AgendaPanel meetings={meetings} state="stale" source="Could not refresh · showing 13:40" />)
  expect(container.querySelector('.cc-panel__foot--stale .cc-icon')).not.toBeNull()
  rerender(<AgendaPanel meetings={meetings} state="ok" source="Updated 14:02" />)
  expect(container.querySelector('.cc-panel__foot .cc-icon')).toBeNull()
})

test('T03.09 AgendaPanel loading shows a skeleton and no empty message (negative)', () => {
  const { container } = render(<AgendaPanel meetings={[]} loading />)
  expect(container.querySelector('.cc-skel')).not.toBeNull()
  expect(screen.queryByText('No more meetings today.')).toBeNull()
  expect(screen.getByRole('region', { name: 'Rest of today' })).toHaveAttribute('aria-busy', 'true')
})

test('T03.09 two AgendaPanels get different heading ids (negative)', () => {
  render(
    <>
      <AgendaPanel meetings={[]} title="Today" />
      <AgendaPanel meetings={[]} title="Tomorrow" />
    </>,
  )
  expect(screen.getByRole('region', { name: 'Today' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Tomorrow' })).toBeInTheDocument()
})
