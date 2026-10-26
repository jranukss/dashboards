import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { MeetingRow } from './MeetingRow'

test('T03.05 MeetingRow shows time, title and meta, and Join is named "Join ‹title›" and opens a new tab', async () => {
  const { container } = render(<MeetingRow time="14:30" title="Acme weekly sync" meta="30 min · Google Meet" joinUrl="https://meet.example.com/a" />)
  expect(screen.getByText('14:30')).toHaveClass('mono-sm')
  expect(screen.getByText('30 min · Google Meet')).toBeInTheDocument()
  const join = screen.getByRole('link', { name: 'Join Acme weekly sync' })
  expect(join).toHaveAttribute('href', 'https://meet.example.com/a')
  expect(join).toHaveAttribute('target', '_blank')
  expect(join).toHaveAttribute('rel', 'noreferrer')
  expect(join).toHaveClass('cc-btn--ghost', 'cc-btn--sm')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 MeetingRow without a join link has no button (negative)', () => {
  render(<MeetingRow time="11:00" title="Lunch" meta="1 h · Cafe Roma" />)
  expect(screen.queryByRole('link')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.getByText('1 h · Cafe Roma')).toBeInTheDocument()
})

test('T03.05 MeetingRow next is the callout with the countdown and the time range', async () => {
  const { container } = render(<MeetingRow next time="14:30" end="15:00" startsIn="in 25 min" title="Acme weekly sync" meta="30 min" joinUrl="https://meet.example.com/a" />)
  expect(container.firstElementChild).toHaveClass('cc-meet', 'cc-meet--next')
  expect(screen.getByText('in 25 min')).toHaveClass('cc-meet__soon')
  expect(screen.getByText('in 25 min')).not.toHaveClass('cc-meet__soon--now')
  expect(screen.getByText('14:30 – 15:00')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Join Acme weekly sync' })).toHaveClass('cc-btn--secondary')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 MeetingRow now reads "Now" in the inverted pill', () => {
  render(<MeetingRow next now startsIn="Now" time="14:30" end="15:00" title="Acme weekly sync" />)
  expect(screen.getByText('Now')).toHaveClass('cc-meet__soon--now')
})

test('T03.05 MeetingRow shows no prep notes or prep action (negative)', () => {
  render(<MeetingRow next time="14:30" end="15:00" startsIn="in 5 min" title="Sync" joinUrl="https://x.example.com" />)
  expect(screen.queryByText(/prep/i)).toBeNull()
  expect(screen.getAllByRole('link')).toHaveLength(1)
})

test('T03.14 MeetingRow keeps a long title whole in the DOM for the 2-line clamp and the callout (CSS cuts the plain row)', () => {
  const title = 'Quarterly planning workshop for the customer portal single sign-on and billing rewrite with the whole platform team (Q4)'
  const { container, rerender } = render(<MeetingRow time="09:15" title={title} />)
  expect(container.querySelector('.cc-meet__title')).toHaveTextContent(title)
  expect(container.firstElementChild).not.toHaveClass('cc-meet--next')
  rerender(<MeetingRow next time="09:15" title={title} />)
  expect(container.firstElementChild).toHaveClass('cc-meet--next')
  expect(container.querySelector('.cc-meet__title')).toHaveTextContent(title)
})
