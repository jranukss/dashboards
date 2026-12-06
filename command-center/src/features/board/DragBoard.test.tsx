import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import type { BoardLane } from '../../ds/organisms/Board'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { DragBoard } from './DragBoard.tsx'

const sent = vi.hoisted(() => vi.fn())
vi.mock('../../data/commands.ts', () => ({ send: sent }))
const canSave = vi.hoisted(() => ({ value: true }))
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave.value }))

const columns: BoardLane[] = (['pending', 'progress', 'waiting', 'review', 'done'] as const).map((status) => ({
  status,
  tasks: status === 'pending' ? [{ id: 't1', title: 'Write' }] : [],
}))

afterEach(() => {
  canSave.value = true
  sent.mockClear()
})

test('T06.02 the grip shows CANNOT_SAVE_REASON and has no keyboard handle while the server is unreachable', () => {
  canSave.value = false
  render(<DragBoard scope={{ projectId: 'p' }} columns={columns} />)
  const grip = screen.getByRole('button', { name: 'Move Write' })
  expect(grip).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(grip).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
})

test('T06.02 the grip keeps its own title and handle while the server is reachable', () => {
  render(<DragBoard scope={{ projectId: 'p' }} columns={columns} />)
  const grip = screen.getByRole('button', { name: 'Move Write' })
  expect(grip).not.toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(grip).toHaveAttribute('aria-describedby')
})

test('T06.02 a click on a card calls the board onOpenTask with that card, not the card own handler (AC 5)', () => {
  const own = vi.fn()
  const open = vi.fn()
  const lanes = columns.map((lane) => (lane.status === 'pending' ? { ...lane, tasks: [{ id: 't1', title: 'Write', onOpen: own }] } : lane))
  render(<DragBoard scope={{ projectId: 'p' }} columns={lanes} onOpenTask={open} />)
  fireEvent.click(screen.getByRole('button', { name: /^Write/ }))
  expect(open).toHaveBeenCalledTimes(1)
  expect(open.mock.calls[0]![0]).toMatchObject({ id: 't1', title: 'Write' })
  expect(own).not.toHaveBeenCalled()
})

test('T06.03 saving controls are disabled with the reason while the server is unreachable', async () => {
  const lanes = columns.map((lane) => (lane.status === 'pending' ? { ...lane, tasks: [{ id: 't1', title: 'Write' }, { id: 't2', title: 'Review' }] } : lane))
  canSave.value = false
  const { rerender } = render(<DragBoard scope={{ projectId: 'p' }} columns={lanes} />)
  fireEvent.click(screen.getByRole('button', { name: 'Move Write' }))
  // The menu still opens; every item is off and says why.
  const items = await screen.findAllByRole('menuitem')
  expect(items.map((item) => item.textContent)).toEqual(['Move to top', 'Move up', 'Move down', 'Move to bottom', 'In progress', 'Waiting for you', 'In review', 'Done'])
  await waitFor(() => items.forEach((item) => expect(item).toHaveAttribute('title', CANNOT_SAVE_REASON)))
  for (const item of items) {
    expect(item).toBeDisabled()
    fireEvent.click(item)
  }
  expect(sent).not.toHaveBeenCalled()

  // The server is back: the open menu works again without a reload, and no stale reason is left.
  canSave.value = true
  rerender(<DragBoard scope={{ projectId: 'p' }} columns={lanes} />)
  await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Move down' })).toBeEnabled())
  expect(screen.getByRole('menuitem', { name: 'Move down' })).not.toHaveAttribute('title')
  expect(screen.getByRole('menuitem', { name: 'Done' })).toBeEnabled()
  // The first card is still at the top of its lane: only the items that would move it are off.
  expect(screen.getByRole('menuitem', { name: 'Move to top' })).toBeDisabled()
})

test('T07.04 saving controls are disabled with the reason while the server is unreachable: Start in Claude and Try again on a card', async () => {
  const tasks = (action: 'start' | 'retry' | 'open') => columns.map((lane) => (lane.status === 'pending' ? { ...lane, tasks: [{ id: 't1', title: 'Write', action }] } : lane))
  const act = vi.fn()
  canSave.value = false
  const { rerender } = render(<DragBoard scope={{ projectId: 'p' }} columns={tasks('start')} onTaskAction={act} />)
  const start = screen.getByRole('button', { name: 'Start in Claude: Write' })
  expect(start).toHaveAttribute('aria-disabled', 'true')
  expect(start).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(start).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  await userEvent.click(start)
  rerender(<DragBoard scope={{ projectId: 'p' }} columns={tasks('retry')} onTaskAction={act} />)
  expect(screen.getByRole('button', { name: 'Try again: Write' })).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('button', { name: 'Try again: Write' })).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(screen.getByRole('button', { name: 'Try again: Write' })).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  expect(act).not.toHaveBeenCalled()

  // Open conversation saves nothing, so it stays on; the server is back and Try again works without a reload.
  rerender(<DragBoard scope={{ projectId: 'p' }} columns={tasks('open')} onTaskAction={act} />)
  expect(screen.getByRole('button', { name: 'Open conversation: Write' })).toBeEnabled()
  canSave.value = true
  rerender(<DragBoard scope={{ projectId: 'p' }} columns={tasks('retry')} onTaskAction={act} />)
  const retry = screen.getByRole('button', { name: 'Try again: Write' })
  expect(retry).toBeEnabled()
  expect(retry).not.toHaveAttribute('title')
  fireEvent.click(retry)
  expect(act).toHaveBeenCalledWith(expect.objectContaining({ id: 't1', action: 'retry' }))
})

test('T16.20 an unrelated re-render writes no grip or action attribute', async () => {
  const lanes = columns.map((lane) => (lane.status === 'pending' ? { ...lane, tasks: [{ id: 't1', title: 'Write', action: 'start' as const }] } : lane))
  for (const reachable of [true, false]) {
    canSave.value = reachable
    const { rerender, unmount } = render(<DragBoard scope={{ projectId: 'p' }} columns={lanes} />)
    const observer = new MutationObserver(() => {})
    observer.observe(document.body, { attributes: true, subtree: true })
    rerender(<DragBoard scope={{ projectId: 'p' }} columns={lanes} />)
    rerender(<DragBoard scope={{ projectId: 'p' }} columns={lanes.map((l) => ({ ...l }))} />)
    const records = observer.takeRecords().map((r) => `${r.attributeName} on ${(r.target as Element).className}`)
    observer.disconnect()
    expect(records).toEqual([])
    unmount()
  }
})

test('T16.20 cannot save: grip title and describedby set, actions aria-disabled; back to normal when it can save', () => {
  const lanes = columns.map((lane) => (lane.status === 'pending' ? { ...lane, tasks: [{ id: 't1', title: 'Write', action: 'start' as const }] } : lane))
  const tree = () => <DragBoard scope={{ projectId: 'p' }} columns={lanes} />
  const { rerender } = render(tree())
  const grip = screen.getByRole('button', { name: 'Move Write' })
  const ownTitle = grip.getAttribute('title')
  canSave.value = false
  rerender(tree())
  expect(grip).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(grip).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  expect(screen.getByRole('button', { name: 'Start in Claude: Write' })).toHaveAttribute('aria-disabled', 'true')
  canSave.value = true
  rerender(tree())
  expect(grip.getAttribute('title')).toBe(ownTitle)
  expect(grip.getAttribute('aria-describedby')).not.toBe('cannot-save')
  expect(grip).not.toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  const start = screen.getByRole('button', { name: 'Start in Claude: Write' })
  expect(start).not.toHaveAttribute('aria-disabled')
  expect(start).not.toHaveAttribute('title')
})

test('T16.25 an arrow key during a keyboard drag does not open the Move menu; the arrow on a grip with no drag does', async () => {
  const lanes = columns.map((lane) => (lane.status === 'pending' ? { ...lane, tasks: [{ id: 't1', title: 'Write' }, { id: 't2', title: 'Review' }] } : lane))
  render(<DragBoard scope={{ projectId: 'p' }} columns={lanes} />)
  const live = () => expect(document.querySelector('[id^="DndLiveRegion"]'))
  const grip = screen.getByRole('button', { name: 'Move Write' })
  grip.focus()
  fireEvent.keyDown(grip, { key: ' ', code: 'Space' })
  await waitFor(() => live().toHaveTextContent(/^Picked up Write/))
  fireEvent.keyDown(grip, { key: 'ArrowDown', code: 'ArrowDown' })
  expect(grip).toHaveAttribute('aria-expanded', 'false')
  fireEvent.keyDown(grip, { key: ' ', code: 'Space' })
  await waitFor(() => live().toHaveTextContent(/^Dropped Write|^Cancelled/))
  expect(grip).toHaveAttribute('aria-expanded', 'false')
  // The drop leaves the menu working: the arrow, and a click, open it.
  fireEvent.keyDown(grip, { key: 'ArrowDown', code: 'ArrowDown' })
  expect(await screen.findByRole('menu')).toBeInTheDocument()
  expect(grip).toHaveAttribute('aria-expanded', 'true')
})
