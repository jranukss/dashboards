import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { SessionNote } from './SessionNote'

test('T16.07 an error note is an alert; the other kinds are plain text with no live region (negative)', async () => {
  const { container } = render(
    <>
      <SessionNote kind="error">Couldn't send: the helper is not running.</SessionNote>
      <SessionNote kind="result">Worked for 2 min 14 s</SessionNote>
      <SessionNote kind="divider">Earlier in this conversation</SessionNote>
      <SessionNote kind="stopped">Stopped by you. Send a message to continue.</SessionNote>
      <SessionNote>Switched to the terminal</SessionNote>
    </>,
  )
  const alerts = screen.getAllByRole('alert')
  expect(alerts).toHaveLength(1)
  expect(alerts[0]).toHaveTextContent("Couldn't send")
  expect(container.querySelectorAll('[aria-live], [role="status"]')).toHaveLength(0)
  expect(container.querySelector('.cc-note--divider')).toHaveTextContent('Earlier in this conversation')
  expect(container.querySelectorAll('.cc-note__rule[aria-hidden="true"]')).toHaveLength(2)
  expect(container.querySelector('.cc-note--info .cc-note__icon')).toHaveAttribute('aria-hidden', 'true')
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.07 Try again shows only when an action is given; title and hint render', () => {
  const { rerender } = render(<SessionNote kind="error" title="Claude stopped">Usage limit reached.</SessionNote>)
  expect(screen.queryByRole('button')).toBeNull()
  rerender(
    <SessionNote kind="error" title="Claude stopped" hint="It does not retry on its own." action={<button type="button">Try again</button>}>
      Usage limit reached.
    </SessionNote>,
  )
  expect(screen.getByRole('alert')).toContainElement(screen.getByRole('button', { name: 'Try again' }))
  expect(screen.getByText('Claude stopped')).toHaveClass('cc-note__title')
  expect(screen.getByText('It does not retry on its own.')).toHaveClass('cc-note__hint')
})
