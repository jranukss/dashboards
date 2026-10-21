import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { STATUSES, type Status } from '../model'
import { StatusBadge } from './StatusBadge'

const words: Record<Status, string> = {
  pending: 'Pending',
  progress: 'In progress',
  waiting: 'Waiting for you',
  review: 'In review',
  done: 'Done',
}

test.each(STATUSES)('T03.02 StatusBadge %s shows its word as text and hides the dot', async (status) => {
  const { container } = render(<StatusBadge status={status} />)
  const badge = container.firstElementChild!
  expect(badge).toHaveTextContent(words[status])
  expect(badge).toHaveClass('cc-badge', 'caption', `cc-badge--${status}`)
  expect(badge.querySelector('.cc-badge__dot')).toHaveAttribute('aria-hidden', 'true')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 StatusBadge children shorten the word', () => {
  render(<StatusBadge status="waiting">Waiting</StatusBadge>)
  expect(screen.getByText('Waiting')).toHaveClass('cc-badge--waiting')
})

test('T03.02 an unknown status falls back to Pending, never a dot alone (negative)', () => {
  const { container } = render(<StatusBadge status={'paused' as Status} />)
  expect(container.firstElementChild).toHaveTextContent('Pending')
  expect(container.firstElementChild).toHaveClass('cc-badge--pending')
})
