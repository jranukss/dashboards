import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Toast } from './Toast'

test.each([
  ['success', 'status'],
  ['info', 'status'],
  ['warning', 'alert'],
  [undefined, 'status'],
] as const)('T03.06 Toast tone %s has role %s', async (tone, role) => {
  const { container } = render(<Toast tone={tone}>Saved</Toast>)
  expect(screen.getByRole(role)).toHaveTextContent('Saved')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.06 Toast shows the icon of its tone, hidden from assistive tech, and a custom icon replaces it', () => {
  const { container, rerender } = render(<Toast tone="warning">Check</Toast>)
  const icon = container.querySelector('.cc-toast__icon')!
  expect(icon).toHaveAttribute('aria-hidden', 'true')
  const before = icon.innerHTML
  rerender(<Toast tone="warning" icon="refresh">Check</Toast>)
  expect(container.querySelector('.cc-toast__icon')!.innerHTML).not.toBe(before)
})

test('T03.06 Toast action is a ghost button, or primary for a warning, and Close calls onClose', async () => {
  const onAction = vi.fn()
  const onClose = vi.fn()
  const { rerender } = render(<Toast action="View" onAction={onAction} onClose={onClose}>Task moved</Toast>)
  const view = screen.getByRole('button', { name: 'View' })
  expect(view).toHaveClass('cc-btn--ghost')
  await userEvent.click(view)
  expect(onAction).toHaveBeenCalledTimes(1)
  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(onClose).toHaveBeenCalledTimes(1)
  rerender(<Toast tone="warning" action="Respond" onClose={onClose}>Claude needs an answer</Toast>)
  expect(screen.getByRole('button', { name: 'Respond' })).toHaveClass('cc-btn--primary')
})

test('T03.06 Toast onClose null hides Close, and no action means no action button (negative)', () => {
  render(<Toast onClose={null}>Done</Toast>)
  expect(screen.queryByRole('button')).toBeNull()
})

test('T03.06 Toast shortcut shows the key beside the action and links it with aria-keyshortcuts', () => {
  const { container } = render(<Toast action="Undo" shortcut="Ctrl Z">Task deleted</Toast>)
  expect(container.querySelector('kbd')).toHaveTextContent('Ctrl Z')
  expect(screen.getByRole('button', { name: 'Undo' })).toHaveAttribute('aria-keyshortcuts', 'Control+Z')
})

test('T03.06 Toast never takes focus, and wraps a long text', () => {
  render(<Toast action="Undo">{'A very long message '.repeat(20)}</Toast>)
  expect(document.body).toHaveFocus()
  expect(screen.getByRole('status').querySelector('.cc-toast__text')).toBeInTheDocument()
})

test('T04.05 Toast actionDisabled and actionTitle disable the action and set its title', async () => {
  const onAction = vi.fn()
  render(<Toast action="Undo" shortcut="Ctrl Z" onAction={onAction} actionDisabled actionTitle="Not now.">Deleted</Toast>)
  const undo = screen.getByRole('button', { name: 'Undo' })
  expect(undo).toHaveAttribute('aria-disabled', 'true')
  expect(undo).toHaveAttribute('title', 'Not now.')
  expect(undo).toHaveAccessibleDescription('Not now.')
  expect(screen.getByText('Ctrl Z')).toBeInTheDocument()
  await userEvent.click(undo)
  expect(onAction).not.toHaveBeenCalled()
})

test('T04.05 Toast without the new props leaves the action enabled with no title', () => {
  render(<Toast action="Undo" onAction={vi.fn()}>Deleted</Toast>)
  const undo = screen.getByRole('button', { name: 'Undo' })
  expect(undo).toBeEnabled()
  expect(undo).not.toHaveAttribute('title')
  expect(undo).not.toHaveAttribute('disabled')
})
