import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { AttentionPanel, type AttentionItem } from './AttentionPanel'

const item = (n: number, extra: Partial<AttentionItem> = {}): AttentionItem => ({ id: `i${n}`, title: `Question ${n}`, project: { name: 'Acme', color: 'teal' }, question: 'Okta or Auth0?', asked: 'asked 2 min ago', ...extra })

test('T03.09 AttentionPanel is a section "Waiting for you" with a list, a heading with a button per item and Respond to ‹title›', async () => {
  const onOpen = vi.fn()
  const onRespond = vi.fn()
  const { container } = render(<AttentionPanel items={[item(1, { onOpen, onRespond }), item(2)]} />)
  const panel = screen.getByRole('region', { name: 'Waiting for you' })
  expect(within(panel).getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getByText('2 questions')).toBeInTheDocument()
  const heading = within(panel).getByRole('heading', { level: 3, name: 'Question 1' })
  await userEvent.click(within(heading).getByRole('button', { name: 'Question 1' }))
  expect(onOpen).toHaveBeenCalledOnce()
  await userEvent.click(screen.getByRole('button', { name: 'Respond to Question 1' }))
  expect(onRespond).toHaveBeenCalledOnce()
  expect(screen.getAllByRole('button', { name: /^Respond to / })).toHaveLength(2)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 AttentionPanel has no second "Open in Claude" button and does not announce new items (negative)', () => {
  const { container } = render(<AttentionPanel items={[item(1)]} />)
  expect(screen.queryByRole('button', { name: /open in claude/i })).toBeNull()
  expect(container.querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull()
  expect(screen.getByText('1 question')).toBeInTheDocument()
})

test('T03.09 AttentionPanel empty explains itself and has no list (negative)', async () => {
  const { container } = render(<AttentionPanel items={[]} />)
  expect(screen.getByText('Nothing needs you')).toBeInTheDocument()
  expect(screen.getByText(/When a Claude session stops to ask you something/)).toBeInTheDocument()
  expect(screen.queryByRole('list')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.16 AttentionPanel loading shows no aside text', () => {
  const { container } = render(<AttentionPanel items={[]} loading />)
  expect(container.querySelector('.cc-panel__aside')).toBeEmptyDOMElement()
  expect(screen.queryByText('Nothing needs you')).toBeNull()
  expect(screen.queryByText(/question/)).toBeNull()
  expect(container.querySelector('.cc-skel')).not.toBeNull()
})

test('T03.16 AttentionPanel aside reads Nothing needs you / N question(s) once loaded', () => {
  const { container, rerender } = render(<AttentionPanel items={[]} />)
  const aside = () => container.querySelector('.cc-panel__aside')!.textContent
  expect(aside()).toBe('Nothing needs you')
  rerender(<AttentionPanel items={[item(1)]} />)
  expect(aside()).toBe('1 question')
  rerender(<AttentionPanel items={[item(1), item(2), item(3)]} />)
  expect(aside()).toBe('3 questions')
})

test('T03.09 AttentionPanel shows five and "Show 2 more" expands to all seven', async () => {
  const onShowAll = vi.fn()
  const items = Array.from({ length: 7 }, (_, i) => item(i + 1))
  const { rerender } = render(<AttentionPanel items={items} onShowAll={onShowAll} />)
  expect(screen.getAllByRole('listitem')).toHaveLength(5)
  await userEvent.click(screen.getByRole('button', { name: 'Show 2 more' }))
  expect(onShowAll).toHaveBeenCalledOnce()
  rerender(<AttentionPanel items={items} showAll onShowAll={onShowAll} />)
  expect(screen.getAllByRole('listitem')).toHaveLength(7)
  expect(screen.queryByRole('button', { name: /Show \d+ more/ })).toBeNull()
})

test('T03.09 AttentionPanel at the limit shows no "Show more" (negative)', () => {
  render(<AttentionPanel items={Array.from({ length: 5 }, (_, i) => item(i + 1))} />)
  expect(screen.queryByRole('button', { name: /Show \d+ more/ })).toBeNull()
})

test('T03.09 AttentionPanel long question is cut to four lines and Show all toggles it, announced by aria-expanded', async () => {
  const onToggle = vi.fn()
  const question = 'Should the old login stay? '.repeat(80).trim()
  const { rerender } = render(<AttentionPanel items={[item(1, { question, long: true, onToggle })]} />)
  expect(screen.getByText(question)).toHaveClass('cc-attn__q--clamp')
  const toggle = screen.getByRole('button', { name: 'Show all' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await userEvent.click(toggle)
  expect(onToggle).toHaveBeenCalledOnce()
  rerender(<AttentionPanel items={[item(1, { question, long: true, expanded: true, onToggle })]} />)
  expect(screen.getByText(question)).not.toHaveClass('cc-attn__q--clamp')
  expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true')
})

test('T03.09 AttentionPanel short question has no Show all (negative)', () => {
  render(<AttentionPanel items={[item(1)]} />)
  expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull()
})

test('T03.09 AttentionPanel loading is busy with a skeleton and no empty text (negative)', () => {
  const { container } = render(<AttentionPanel items={[]} loading />)
  expect(screen.getByRole('region', { name: 'Waiting for you' })).toHaveAttribute('aria-busy', 'true')
  expect(container.querySelector('.cc-skel')).not.toBeNull()
  expect(screen.queryByText(/When a Claude session stops/)).toBeNull()
})

test('T03.09 AttentionPanel pulse reaches the live dot only when asked', () => {
  const { container, rerender } = render(<AttentionPanel items={[item(1)]} pulse />)
  expect(container.querySelector('.cc-live--waiting.cc-live--pulse')).not.toBeNull()
  rerender(<AttentionPanel items={[item(1)]} />)
  expect(container.querySelector('.cc-live--pulse')).toBeNull()
})
