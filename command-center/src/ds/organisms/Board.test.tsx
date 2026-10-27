import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { EmptyState } from '../molecules/EmptyState'
import type { TaskCardProps } from '../molecules/TaskCard'
import { Board } from './Board'

const t = (id: string, title: string): TaskCardProps => ({ id, title })
const columns = () => [
  { status: 'pending' as const, tasks: [t('a', 'Alpha'), t('b', 'Bravo'), t('c', 'Charlie')] },
  { status: 'progress' as const, tasks: [t('d', 'Delta')] },
  { status: 'done' as const, tasks: [] },
]
const disabled = () => screen.getAllByRole('menuitem').map((i) => i.getAttribute('aria-disabled') === 'true' || (i as HTMLButtonElement).disabled)

test('T03.08 Board renders one named section per lane in the order given, empty lanes included', async () => {
  const { container } = render(<Board columns={columns()} />)
  const names = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))
  expect(names).toEqual(['Pending, 3 tasks', 'In progress, 1 task', 'Done, 0 tasks'])
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.08 Board gives each card its lane status and passes its handlers the task', async () => {
  const onOpenTask = vi.fn()
  const onTaskAction = vi.fn()
  const cols = [{ status: 'waiting' as const, tasks: [{ id: 'q', title: 'Pick a provider', action: 'respond' as const }] }]
  render(<Board columns={cols} onOpenTask={onOpenTask} onTaskAction={onTaskAction} />)
  await userEvent.click(screen.getByRole('button', { name: 'Pick a provider, Waiting for you' }))
  expect(onOpenTask).toHaveBeenCalledWith(cols[0].tasks[0])
  await userEvent.click(screen.getByRole('button', { name: 'Respond: Pick a provider' }))
  expect(onTaskAction).toHaveBeenCalledWith(cols[0].tasks[0])
})

test('T03.08 Board Add task shows only in the Pending lane, named by addLabel, and calls onAdd', async () => {
  const onAdd = vi.fn()
  render(<Board columns={columns()} onAdd={onAdd} addLabel="Add task to Playground" />)
  const buttons = screen.getAllByRole('button', { name: /^Add task/ })
  expect(buttons).toHaveLength(1)
  expect(within(screen.getByRole('region', { name: 'Pending, 3 tasks' })).getByRole('button', { name: 'Add task to Playground' })).toBe(buttons[0])
  await userEvent.click(buttons[0])
  expect(onAdd).toHaveBeenCalledOnce()
})

test('T03.08 Board with onMove: the Move menu lists top, up, down, bottom (disabled at the ends), then each other lane (AC 5)', async () => {
  render(<Board columns={columns()} onMove={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Move Alpha' }))
  expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Move to top', 'Move up', 'Move down', 'Move to bottom', 'In progress', 'Done'])
  expect(disabled()).toEqual([true, true, false, false, false, false])
})

test('T03.08 Board Move menu disables down and bottom on the last card, and all four in a one-card lane', async () => {
  render(<Board columns={columns()} onMove={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Move Charlie' }))
  expect(disabled()).toEqual([false, false, true, true, false, false])
  await userEvent.keyboard('{Escape}')
  await userEvent.click(screen.getByRole('button', { name: 'Move Delta' }))
  expect(disabled()).toEqual([true, true, true, true, false, false])
})

test('T03.08 Board reports a Move menu choice as (task, status, index): within the lane and to the top of another lane', async () => {
  const onMove = vi.fn()
  const cols = columns()
  render(<Board columns={cols} onMove={onMove} />)
  await userEvent.click(screen.getByRole('button', { name: 'Move Bravo' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Move to bottom' }))
  expect(onMove).toHaveBeenLastCalledWith(cols[0].tasks[1], 'pending', 2)
  await userEvent.click(screen.getByRole('button', { name: 'Move Bravo' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Move up' }))
  expect(onMove).toHaveBeenLastCalledWith(cols[0].tasks[1], 'pending', 0)
  await userEvent.click(screen.getByRole('button', { name: 'Move Bravo' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Done' }))
  expect(onMove).toHaveBeenLastCalledWith(cols[0].tasks[1], 'done', 0)
})

test('T03.08 Board without onMove has a plain grip, no menu (negative)', () => {
  render(<Board columns={columns()} />)
  expect(screen.getByRole('button', { name: 'Move Alpha' })).not.toHaveAttribute('aria-haspopup')
})

test('T03.08 Board general tasks: three lanes only, no Waiting for you or In review (negative)', () => {
  render(<Board columns={columns()} />)
  expect(screen.queryByRole('region', { name: /Waiting for you|In review/ })).toBeNull()
})

test('T03.08 Board empty shows in the Pending lane only when it has no cards, and Pending then has no Add task row (CR-011)', () => {
  const cols = [{ status: 'pending' as const, tasks: [] }, { status: 'progress' as const, tasks: [] }]
  render(<Board columns={cols} onAdd={() => {}} empty={<EmptyState compact headingLevel={4} title="No tasks in Playground yet" />} />)
  const pending = screen.getByRole('region', { name: 'Pending, 0 tasks' })
  expect(within(pending).getByRole('heading', { name: 'No tasks in Playground yet' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Add task/ })).toBeNull()
  expect(within(screen.getByRole('region', { name: 'In progress, 0 tasks' })).queryByRole('heading')).toBeNull()
})

test('T03.08 Board readOnly: no grips, no actions, no Add task, "Nothing here" in empty lanes, no Move menu', () => {
  const cols = [{ status: 'pending' as const, tasks: [{ id: 'a', title: 'Alpha', action: 'start' as const }] }, { status: 'done' as const, tasks: [] }]
  render(<Board columns={cols} readOnly onAdd={() => {}} onMove={() => {}} />)
  expect(screen.queryByRole('button', { name: 'Move Alpha' })).toBeNull()
  expect(screen.queryByRole('button', { name: /Start in Claude/ })).toBeNull()
  expect(screen.queryByRole('button', { name: /Add task/ })).toBeNull()
  expect(screen.getByText('Nothing here')).toBeInTheDocument()
})

test('T03.08 Board loading shows skeleton cards in every lane', () => {
  const { container } = render(<Board columns={columns()} loading />)
  expect(container.querySelectorAll('.cc-task--loading')).toHaveLength(6)
})

test('T03.08 Board passes a lane its drop target and Show older', async () => {
  const onShowOlder = vi.fn()
  const cols = [{ status: 'done' as const, tasks: [t('x', 'Shipped')], olderCount: 3, onShowOlder, dropTarget: true }]
  render(<Board columns={cols} />)
  expect(screen.getByRole('region', { name: 'Done, 1 task' })).toHaveClass('cc-lane--target')
  await userEvent.click(screen.getByRole('button', { name: 'Show older (3)' }))
  expect(onShowOlder).toHaveBeenCalledOnce()
})

test('T03.08 Board is the sideways-scrolling container and takes a class', () => {
  const { container } = render(<Board columns={columns()} className="x" />)
  expect(container.firstElementChild).toHaveClass('cc-board', 'x')
})

test('T05.02 board-level handlers, status and Move menu win over the task\'s own', async () => {
  const own = { onOpen: vi.fn(), onAction: vi.fn(), onMenu: vi.fn() }
  const onOpenTask = vi.fn()
  const onTaskAction = vi.fn()
  const onMove = vi.fn()
  const task: TaskCardProps = {
    id: 'a',
    title: 'Alpha',
    action: 'start',
    status: 'done',
    onOpen: own.onOpen,
    onAction: own.onAction,
    moveMenu: [{ label: 'Own item', onSelect: own.onMenu }],
  }
  const cols = [
    { status: 'pending' as const, tasks: [task] },
    { status: 'review' as const, tasks: [] },
    { status: 'done' as const, tasks: [] },
  ]
  render(<Board columns={cols} onOpenTask={onOpenTask} onTaskAction={onTaskAction} onMove={onMove} />)

  await userEvent.click(screen.getByRole('button', { name: 'Alpha, Pending' }))
  expect(screen.queryByRole('button', { name: 'Alpha, Done' })).toBeNull()
  expect(onOpenTask).toHaveBeenCalledWith(task)
  await userEvent.click(screen.getByRole('button', { name: 'Start in Claude: Alpha' }))
  expect(onTaskAction).toHaveBeenCalledWith(task)

  await userEvent.click(screen.getByRole('button', { name: 'Move Alpha' }))
  expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Move to top', 'Move up', 'Move down', 'Move to bottom', 'In review', 'Done'])
  await userEvent.click(screen.getByRole('menuitem', { name: 'In review' }))
  expect(onMove).toHaveBeenCalledWith(task, 'review', 0)

  expect(own.onOpen).not.toHaveBeenCalled()
  expect(own.onAction).not.toHaveBeenCalled()
  expect(own.onMenu).not.toHaveBeenCalled()
})
