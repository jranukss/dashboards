import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { BoardLane } from '../../ds/organisms/Board'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { DragBoard } from './DragBoard.tsx'

const canSave = vi.hoisted(() => ({ value: true }))
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave.value }))

const columns: BoardLane[] = (['pending', 'progress', 'waiting', 'review', 'done'] as const).map((status) => ({
  status,
  tasks: status === 'pending' ? [{ id: 't1', title: 'Write' }] : [],
}))

afterEach(() => {
  canSave.value = true
})

test('T06.02 the grip shows CANNOT_SAVE_REASON and has no keyboard handle while the server is unreachable', () => {
  canSave.value = false
  render(<DragBoard scope={{ projectId: 'p' }} columns={columns} />)
  const grip = screen.getByRole('button', { name: 'Move Write' })
  expect(grip).toHaveAttribute('title', CANNOT_SAVE_REASON)
  expect(grip).not.toHaveAttribute('aria-describedby')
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
