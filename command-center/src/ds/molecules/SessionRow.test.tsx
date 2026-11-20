import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { SessionRow } from './SessionRow'

const base = { title: 'Fix login copy', owner: { label: 'Playground', color: 'teal' }, line: 'Run `npm test`?', time: '2 min ago', view: 'chat' as const }

test('T16.07 a session row is one control named title, owner, state, line, time, view in visible order, with no aria-label to disagree with the text', async () => {
  const { container } = render(<SessionRow {...base} state="waiting" href="/s/1" />)
  const link = screen.getByRole('link', { name: /^Fix login copy.*Playground.*npm test.*Waiting for you.*2 min ago.*Chat$/ })
  expect(link).toHaveAttribute('href', '/s/1')
  expect(container.querySelectorAll('a, button')).toHaveLength(1)
  const order = ['Fix login copy', 'Playground', 'Run `npm test`?', 'Waiting for you', '2 min ago', 'Chat'].map((t) => link.textContent!.indexOf(t))
  expect(order.every((i) => i >= 0)).toBe(true)
  expect(link).not.toHaveAttribute('aria-label')
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.07 onOpen makes it a button; without owner, line, time and view the name is title and state, nothing else', async () => {
  const onOpen = vi.fn()
  render(<SessionRow title="General chat" state="idle" onOpen={onOpen} />)
  const button = screen.getByRole('button', { name: /^General chat.*Idle$/ })
  await userEvent.click(button)
  expect(onOpen).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('link')).toBeNull()
})

test.each([
  ['working', 'Working'],
  ['waiting', 'Waiting for you'],
  ['idle', 'Idle'],
  ['stopped', 'Stopped'],
] as const)('T16.07 a %s session shows %s and the Terminal view with its icon', async (state, word) => {
  const { container } = render(<SessionRow {...base} view="terminal" state={state} onOpen={() => {}} />)
  expect(screen.getByRole('button')).toHaveAccessibleName(new RegExp(`${word}.*Terminal$`))
  expect(container.querySelector('.cc-srow__view')).toHaveTextContent('Terminal')
  expect(container.querySelector(`.cc-badge--s-${state}`)).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.07 the owner dot shows only when the owner has a colour (General conversation has none)', () => {
  const { container, rerender } = render(<SessionRow title="T" state="idle" owner={{ label: 'General conversation' }} onOpen={() => {}} />)
  expect(container.querySelector('.cc-dot')).toBeNull()
  rerender(<SessionRow title="T" state="idle" owner={{ label: 'Playground', color: 'teal' }} onOpen={() => {}} />)
  expect(container.querySelector('.cc-dot')).toBeInTheDocument()
})
