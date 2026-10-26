import { fireEvent, render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Button } from '../atoms/Button'
import { Banner } from './Banner'

test('T03.07 Banner neutral is a status with a hidden icon, the bold title and the text', async () => {
  const { container } = render(<Banner title="This project is archived.">Its tasks are read-only.</Banner>)
  const banner = screen.getByRole('status')
  expect(banner).toHaveClass('cc-banner--neutral')
  expect(banner).toHaveTextContent('This project is archived. Its tasks are read-only.')
  expect(container.querySelector('.cc-banner__icon')).toHaveAttribute('aria-hidden', 'true')
  expect(container.querySelector('b')).toHaveTextContent('This project is archived.')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.07 Banner warning is an alert by default, and urgent overrides the role either way', () => {
  const warning = render(<Banner tone="warning" title="Folder missing.">Pick the folder again.</Banner>)
  expect(screen.getByRole('alert')).toHaveClass('cc-banner--warning')
  warning.unmount()
  const quiet = render(<Banner tone="warning" urgent={false}>Heads up.</Banner>)
  expect(screen.getByRole('status')).toBeInTheDocument()
  quiet.unmount()
  render(<Banner urgent>Something broke.</Banner>)
  expect(screen.getByRole('alert')).toHaveClass('cc-banner--neutral')
})

test('T03.07 Banner accent has its own tone class, and the icon can be chosen', () => {
  const { container } = render(<Banner tone="accent" icon="spark">Claude hooks are available.</Banner>)
  expect(screen.getByRole('status')).toHaveClass('cc-banner--accent')
  expect(container.querySelector('.cc-banner__icon svg')).not.toBeNull()
})

test('T03.07 Banner shows the one action it is given, and a real button inside it is reachable by name', () => {
  const onClick = vi.fn()
  render(<Banner action={<Button size="sm" onClick={onClick}>Unarchive project</Button>}>Archived.</Banner>)
  fireEvent.click(screen.getByRole('button', { name: 'Unarchive project' }))
  expect(onClick).toHaveBeenCalledOnce()
})

test('T03.07 Banner has no Close unless onClose is given (negative), and Close is named by closeLabel', () => {
  const { rerender } = render(<Banner>One-time notice.</Banner>)
  expect(screen.queryByRole('button')).toBeNull()
  const onClose = vi.fn()
  rerender(<Banner onClose={onClose}>One-time notice.</Banner>)
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(onClose).toHaveBeenCalledOnce()
  rerender(<Banner onClose={onClose} closeLabel="Dismiss hooks notice">One-time notice.</Banner>)
  expect(screen.getByRole('button', { name: 'Dismiss hooks notice' })).toBeInTheDocument()
})

test('T03.07 Banner without a title renders no empty bold element', () => {
  const { container } = render(<Banner>Server unreachable.</Banner>)
  expect(container.querySelector('b')).toBeNull()
})
