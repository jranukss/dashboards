import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { SessionLog } from './SessionLog'

test('T16.09 the log is role=log, live off, focusable and named; the status region is separate', () => {
  render(
    <SessionLog status="Claude finished">
      <p>Hello</p>
    </SessionLog>,
  )
  const log = screen.getByRole('log', { name: 'Session messages' })
  expect(log).toHaveAttribute('aria-live', 'off')
  expect(log).toHaveAttribute('tabindex', '0')
  expect(log).toHaveTextContent('Hello')
  const status = screen.getByRole('status')
  expect(status).toHaveTextContent('Claude finished')
  expect(log.contains(status)).toBe(false)
})

test('T16.09 New messages shows only when jump is set and calls onJump', async () => {
  const user = userEvent.setup()
  const onJump = vi.fn()
  const { rerender } = render(<SessionLog onJump={onJump} />)
  expect(screen.queryByRole('button', { name: 'New messages' })).toBeNull()
  rerender(<SessionLog jump onJump={onJump} />)
  await user.click(screen.getByRole('button', { name: 'New messages' }))
  expect(onJump).toHaveBeenCalledOnce()
  rerender(<SessionLog jump jumpLabel="Jump to latest" />)
  expect(screen.getByRole('button', { name: 'Jump to latest' })).toBeInTheDocument()
})

test('T16.09 the working line shows the activity and elapsed time at the end of the log', () => {
  render(
    <SessionLog working={{ activity: 'Editing calc.py', elapsed: '2 min' }}>
      <p>Hello</p>
    </SessionLog>,
  )
  const line = screen.getByText('Claude is working').closest('p')!
  expect(line).toHaveTextContent('Claude is working · Editing calc.py2 min')
  expect(screen.getByText('Hello').compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('T16.09 the waiting line carries the text it is given', () => {
  render(<SessionLog waiting="Waiting for you" />)
  expect(screen.getByRole('log')).toHaveTextContent('Waiting for you')
})

test('T16.09 reduced motion: the working dot only pulses when asked and the elapsed time is plain text', () => {
  const { container, rerender } = render(<SessionLog working={{ elapsed: '1 min' }} />)
  expect(container.querySelector('.cc-live--pulse')).toBeNull()
  rerender(<SessionLog working={{ elapsed: '2 min', pulse: true }} />)
  expect(container.querySelector('.cc-live--pulse')).not.toBeNull()
  expect(container.querySelector('.cc-slog__time')?.children).toHaveLength(0)
})

test('T16.09 every state has no axe violations', async () => {
  for (const ui of [
    <SessionLog key="a"><p>Hello</p></SessionLog>,
    <SessionLog key="b" working={{ activity: 'Editing calc.py', elapsed: '2 min' }} status="Claude is working" />,
    <SessionLog key="c" waiting="Waiting for you" jump />,
  ]) {
    const { container, unmount } = render(ui)
    expect(await axe(container)).toHaveNoViolations()
    unmount()
  }
})
