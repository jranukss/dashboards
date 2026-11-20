import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { ActivityGroup, type ActivityItem } from './ActivityGroup'

const done: ActivityItem[] = [
  { kind: 'read', label: 'Read calc.py' },
  { kind: 'edit', label: 'Edited calc.py', detail: '--- a\n+++ b' },
  { kind: 'run', label: 'Ran npm test', detail: 'PASS 12 tests' },
  { kind: 'search', label: 'Searched for "add"' },
]

test('T16.07 the header is a button named "Steps: 4 steps" that toggles with Enter and Space and keeps aria-expanded and aria-controls in step', async () => {
  const onToggle = vi.fn()
  const { container } = render(<ActivityGroup items={done} onToggle={onToggle} />)
  const head = screen.getByRole('button', { name: /^Steps:[ ]?4 steps$/ })
  expect(head).toHaveAttribute('aria-expanded', 'false')
  expect(container.querySelector('ul')).toBeNull()
  head.focus()
  await userEvent.keyboard('{Enter}')
  expect(head).toHaveAttribute('aria-expanded', 'true')
  const list = container.querySelector('ul')!
  expect(head).toHaveAttribute('aria-controls', list.id)
  await userEvent.keyboard(' ')
  expect(head).toHaveAttribute('aria-expanded', 'false')
  expect(onToggle.mock.calls).toEqual([[true], [false]])
})

test('T16.07 a row with output is a button; its output is a focusable region named by its label', async () => {
  const { container } = render(<ActivityGroup items={done} defaultOpen />)
  const row = screen.getByRole('button', { name: /Ran npm test/ })
  expect(row).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('region')).toBeNull()
  await userEvent.click(row)
  const out = screen.getByRole('region', { name: 'Details of Ran npm test; use arrow keys to scroll' })
  expect(out).toHaveAttribute('tabindex', '0')
  expect(out).toHaveTextContent('PASS 12 tests')
  expect(row).toHaveAttribute('aria-controls', out.id)
  expect(screen.queryByRole('button', { name: /Read calc.py/ })).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.07 running shows the running step; failed reads "4 steps, 1 failed"; states are words', async () => {
  const { container, rerender } = render(<ActivityGroup items={[{ label: 'Read a.ts' }, { kind: 'edit', label: 'Editing calc.py', state: 'running' }]} defaultOpen />)
  expect(screen.getByRole('button', { name: /^Steps:[ ]?Editing calc.py$/ })).toBeInTheDocument()
  expect(container.firstElementChild).toHaveClass('cc-act--running')
  expect(container.querySelector('.cc-act__row--running')).toHaveTextContent('Running')
  rerender(<ActivityGroup items={[...done.slice(0, 3), { kind: 'run', label: 'Ran lint', state: 'failed' }]} defaultOpen />)
  expect(screen.getByRole('button', { name: /^Steps:[ ]?4 steps, 1 failed$/ })).toBeInTheDocument()
  expect(container.firstElementChild).toHaveClass('cc-act--failed')
  expect(container.querySelector('.cc-act__row--failed')).toHaveTextContent('Failed')
  expect(container.querySelector('.cc-act__row--done .cc-sr')).toHaveTextContent('Done')
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.07 a thinking row is collapsed by default and its text stays hidden until opened (negative)', async () => {
  render(<ActivityGroup defaultOpen items={[{ kind: 'think', label: 'Thought for 8 s', detail: 'Maybe the redirect drops the query string.' }]} />)
  expect(screen.queryByText(/redirect drops/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /Thought for 8 s/ }))
  expect(screen.getByText(/redirect drops/)).toBeInTheDocument()
})

test('T16.07 a row can start open, a controlled group follows its open prop, and the summary prop wins', () => {
  const { rerender } = render(<ActivityGroup open={false} summary="Fixed it" items={[{ label: 'Ran x', detail: 'out', open: true }]} />)
  const head = screen.getByRole('button', { name: /^Steps:[ ]?Fixed it$/ })
  expect(head).toHaveAttribute('aria-expanded', 'false')
  rerender(<ActivityGroup open summary="Fixed it" items={[{ label: 'Ran x', detail: 'out', open: true }]} />)
  expect(head).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('region', { name: /Details of Ran x/ })).toBeInTheDocument()
})
