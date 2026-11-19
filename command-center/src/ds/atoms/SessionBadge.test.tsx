import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { SessionBadge, type SessionState } from './SessionBadge'

const words: Record<SessionState, string> = { working: 'Working', waiting: 'Waiting for you', idle: 'Idle', stopped: 'Stopped' }

test.each(Object.keys(words) as SessionState[])('T16.01 SessionBadge %s shows its word as text and hides the mark', async (state) => {
  const { container } = render(<SessionBadge state={state} />)
  const badge = container.firstElementChild!
  expect(badge).toHaveTextContent(words[state])
  expect(badge).toHaveClass('cc-badge', 'caption', `cc-badge--s-${state}`)
  expect(badge.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.01 only working and waiting show a live dot; pulse adds the pulse class (negative: none by default)', () => {
  const { container, rerender } = render(<SessionBadge state="working" />)
  expect(container.querySelector('.cc-live')).not.toHaveClass('cc-live--pulse')
  rerender(<SessionBadge state="working" pulse />)
  expect(container.querySelector('.cc-live')).toHaveClass('cc-live--pulse')
  rerender(<SessionBadge state="stopped" pulse />)
  expect(container.querySelector('.cc-live')).toBeNull()
})

test('T16.01 children replace the word; an unknown state falls back to Idle', () => {
  const { rerender } = render(<SessionBadge state="waiting">Waiting</SessionBadge>)
  expect(screen.getByText('Waiting')).toHaveClass('cc-badge--s-waiting')
  rerender(<SessionBadge state={'paused' as SessionState} />)
  expect(screen.getByText('Idle')).toHaveClass('cc-badge--s-idle')
})
