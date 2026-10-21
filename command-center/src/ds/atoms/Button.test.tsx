import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Button } from './Button'

test('T03.02 Button is a native button named by its label, secondary and md by default', async () => {
  const { container } = render(<Button icon="plus">Add task</Button>)
  const button = screen.getByRole('button', { name: 'Add task' })
  expect(button).toHaveAttribute('type', 'button')
  expect(button).toHaveClass('cc-btn', 'cc-focus', 'cc-btn--secondary')
  expect(button).not.toHaveClass('cc-btn--md')
  expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 Enter and Space run the action once each', async () => {
  const onClick = vi.fn()
  render(<Button variant="primary" onClick={onClick}>Start in Claude</Button>)
  await userEvent.tab()
  expect(screen.getByRole('button')).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  expect(onClick).toHaveBeenCalledTimes(1)
  await userEvent.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(2)
})

test('T03.02 a loading Button has aria-busy, a spinner instead of the icon, keeps its label and ignores clicks (negative)', async () => {
  const onClick = vi.fn()
  const { container } = render(
    <Button variant="primary" icon="play" loading onClick={onClick}>
      Start in Claude
    </Button>,
  )
  const button = screen.getByRole('button', { name: 'Start in Claude' })
  expect(button).toHaveAttribute('aria-busy', 'true')
  expect(button).toHaveAttribute('aria-disabled', 'true')
  expect(button).toHaveClass('cc-btn--loading')
  expect(button.querySelector('.cc-spin')).toHaveAttribute('aria-hidden', 'true')
  expect(button.querySelector('svg')).toBeNull()
  await userEvent.click(button)
  await userEvent.click(button)
  button.focus()
  await userEvent.keyboard('{Enter}')
  expect(onClick).not.toHaveBeenCalled()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 a disabled Button does not run its action', async () => {
  const onClick = vi.fn()
  render(<Button disabled onClick={onClick}>Archive project</Button>)
  await userEvent.click(screen.getByRole('button'))
  expect(screen.getByRole('button')).toBeDisabled()
  expect(onClick).not.toHaveBeenCalled()
})

test('T03.02 Button with href is a link, and loading stops the navigation', async () => {
  const { rerender } = render(
    <Button href="https://meet.example/x" target="_blank" rel="noopener" iconAfter="external">
      Join
    </Button>,
  )
  const link = screen.getByRole('link', { name: 'Join' })
  expect(link).toHaveAttribute('href', 'https://meet.example/x')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).not.toHaveAttribute('type')
  rerender(<Button href="/settings" loading>Open Settings</Button>)
  const busy = screen.getByRole('link', { name: 'Open Settings' })
  expect(busy).toHaveAttribute('aria-busy', 'true')
  const click = new MouseEvent('click', { bubbles: true, cancelable: true })
  busy.dispatchEvent(click)
  expect(click.defaultPrevented).toBe(true)
})

test('T03.02 Button variants and sizes map to the cc classes', () => {
  render(
    <>
      <Button variant="ghost" size="sm">Small</Button>
      <Button variant="danger" size="lg">Delete task</Button>
      <Button type="submit">Save</Button>
    </>,
  )
  expect(screen.getByRole('button', { name: 'Small' })).toHaveClass('cc-btn--ghost', 'cc-btn--sm')
  expect(screen.getByRole('button', { name: 'Delete task' })).toHaveClass('cc-btn--danger', 'cc-btn--lg')
  expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'submit')
})

test('T03.02 an aria-label that starts with the visible label is kept', () => {
  render(<Button aria-label="Respond: Fix login">Respond</Button>)
  expect(screen.getByRole('button')).toHaveAccessibleName('Respond: Fix login')
})
