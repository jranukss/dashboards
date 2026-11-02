import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { EmptyState } from '../molecules/EmptyState'
import { TaskCard } from '../molecules/TaskCard'
import { BoardColumn } from './BoardColumn'

const cards = (n: number) => Array.from({ length: n }, (_, i) => <TaskCard key={i} title={`Task ${i + 1}`} status="pending" />)

test('T03.08 BoardColumn is a section named "‹status›, N tasks" with a two-digit count hidden from the name', async () => {
  const { container } = render(<BoardColumn status="pending" addable onAdd={() => {}}>{cards(3)}</BoardColumn>)
  const lane = screen.getByRole('region', { name: 'Pending, 3 tasks' })
  expect(lane).toHaveTextContent('03')
  expect(container.querySelector('.cc-lane__count')).toHaveAttribute('aria-hidden', 'true')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.08 BoardColumn says "1 task" for one card and shows 00 for none; an empty lane is still there (negative: never hidden)', () => {
  const one = render(<BoardColumn status="waiting">{cards(1)}</BoardColumn>)
  expect(screen.getByRole('region', { name: 'Waiting for you, 1 task' })).toBeInTheDocument()
  one.unmount()
  render(<BoardColumn status="waiting" />)
  expect(screen.getByRole('region', { name: 'Waiting for you, 0 tasks' })).toHaveTextContent('00')
})

test('T03.08 BoardColumn count overrides the number of children (Done counts the last 7 days only)', () => {
  render(<BoardColumn status="done" count={4} olderCount={9}>{cards(4)}</BoardColumn>)
  expect(screen.getByRole('region', { name: 'Done, 4 tasks' })).toBeInTheDocument()
})

test('T03.08 BoardColumn Add task is a button named "Add task to ‹project›" that starts with its visible text, and calls onAdd', async () => {
  const onAdd = vi.fn()
  render(<BoardColumn status="pending" addable onAdd={onAdd} addLabel="Add task to Playground">{cards(1)}</BoardColumn>)
  const add = screen.getByRole('button', { name: 'Add task to Playground' })
  expect(add).toHaveTextContent('Add task')
  await userEvent.click(add)
  expect(onAdd).toHaveBeenCalledOnce()
})

test('T03.08 BoardColumn Add task is named "Add task" without addLabel, and absent without addable or onAdd (negative)', () => {
  const a = render(<BoardColumn status="pending" addable />)
  expect(screen.getByRole('button', { name: 'Add task' })).toBeInTheDocument()
  a.unmount()
  render(<BoardColumn status="progress" />)
  expect(screen.queryByRole('button')).toBeNull()
})

test('T03.08 BoardColumn with empty shows it instead of its own Add task row (CR-011), and the row returns with a card (negative)', () => {
  const empty = <EmptyState compact headingLevel={4} title="No tasks yet" />
  const none = render(<BoardColumn status="pending" addable onAdd={() => {}} empty={empty} />)
  expect(screen.getByRole('heading', { name: 'No tasks yet' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull()
  none.unmount()
  render(<BoardColumn status="pending" addable onAdd={() => {}} empty={empty}>{cards(1)}</BoardColumn>)
  expect(screen.queryByRole('heading', { name: 'No tasks yet' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Add task' })).toBeInTheDocument()
})

test('T03.08 BoardColumn readOnly says "Nothing here" when empty, has no Add task and ignores empty', () => {
  render(<BoardColumn status="done" readOnly addable onAdd={() => {}} empty={<EmptyState title="Hidden" />} />)
  expect(screen.getByText('Nothing here')).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryByText('Hidden')).toBeNull()
})

test('T03.08 BoardColumn readOnly with cards does not say "Nothing here" (negative)', () => {
  render(<BoardColumn status="done" readOnly>{cards(2)}</BoardColumn>)
  expect(screen.queryByText('Nothing here')).toBeNull()
})

test('T03.08 BoardColumn Show older has aria-expanded, flips its word and calls onShowOlder', async () => {
  const onShowOlder = vi.fn()
  const { rerender } = render(<BoardColumn status="done" olderCount={5} onShowOlder={onShowOlder}>{cards(2)}</BoardColumn>)
  const button = screen.getByRole('button', { name: 'Show older (5)' })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  await userEvent.click(button)
  expect(onShowOlder).toHaveBeenCalledOnce()
  rerender(<BoardColumn status="done" olderCount={5} olderOpen onShowOlder={onShowOlder}>{cards(2)}</BoardColumn>)
  expect(screen.getByRole('button', { name: 'Hide older (5)' })).toHaveAttribute('aria-expanded', 'true')
})

test('T03.08 BoardColumn without older tasks has no Show older (negative)', () => {
  render(<BoardColumn status="done">{cards(1)}</BoardColumn>)
  expect(screen.queryByRole('button', { name: /older/ })).toBeNull()
})

test('T03.08 BoardColumn dropTarget adds the target class', () => {
  render(<BoardColumn status="review" dropTarget>{cards(1)}</BoardColumn>)
  expect(screen.getByRole('region', { name: 'In review, 1 task' })).toHaveClass('cc-lane--target')
})

test('T03.08 BoardColumn loading shows two busy skeleton cards instead of its children, and no empty or Nothing here', () => {
  const { container } = render(<BoardColumn status="pending" loading empty={<EmptyState title="Hidden" />}>{cards(1)}</BoardColumn>)
  expect(container.querySelectorAll('.cc-task--loading[aria-busy="true"]')).toHaveLength(2)
  expect(screen.queryByText('Task 1')).toBeNull()
  expect(screen.queryByText('Hidden')).toBeNull()
})

test('T03.17 BoardColumn draws no count while loading, and is named "‹status›, loading" (TR-012, negative: never 00)', () => {
  const { container } = render(<BoardColumn status="pending" loading />)
  expect(container.querySelector('.cc-lane__count')).toBeNull()
  expect(container).not.toHaveTextContent('00')
  expect(screen.getByRole('region', { name: 'Pending, loading' })).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: /0 tasks/ })).toBeNull()
})

test('T03.17 BoardColumn shows its count again once loaded', () => {
  const { container, rerender } = render(<BoardColumn status="pending" loading>{cards(3)}</BoardColumn>)
  rerender(<BoardColumn status="pending">{cards(3)}</BoardColumn>)
  expect(container.querySelector('.cc-lane__count')).toHaveTextContent('03')
  expect(screen.getByRole('region', { name: 'Pending, 3 tasks' })).toBeInTheDocument()
})

test('T05.07 BoardColumn loading has no Add task row, and shows it once loaded (BUG-039)', () => {
  const { rerender } = render(<BoardColumn status="pending" loading addable onAdd={() => {}} />)
  expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull()
  rerender(<BoardColumn status="pending" addable onAdd={() => {}} />)
  expect(screen.getByRole('button', { name: 'Add task' })).toBeInTheDocument()
})

test('T03.08 BoardColumn unknown status falls back to Pending', () => {
  render(<BoardColumn status={'nope' as never} />)
  expect(screen.getByRole('region', { name: 'Pending, 0 tasks' })).toBeInTheDocument()
})
