import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { Icon } from './Icon'

test('T03.02 a decorative Icon is hidden from assistive tech', async () => {
  const { container } = render(
    <button type="button">
      <Icon name="plus" />
      Add task
    </button>,
  )
  const svg = container.querySelector('svg')!
  expect(svg).toHaveAttribute('aria-hidden', 'true')
  expect(svg).not.toHaveAttribute('role')
  expect(screen.getByRole('button')).toHaveAccessibleName('Add task')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 an Icon with a label is an image named by it', async () => {
  const { container } = render(<Icon name="alert" label="Overdue" />)
  const img = screen.getByRole('img', { name: 'Overdue' })
  expect(img).not.toHaveAttribute('aria-hidden')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 Icon draws in currentColor at 16 px by default, and takes size and stroke', () => {
  const { container, rerender } = render(<Icon name="check" />)
  const svg = () => container.querySelector('svg')!
  expect(svg()).toHaveAttribute('width', '16')
  expect(svg()).toHaveAttribute('stroke', 'currentColor')
  expect(svg()).toHaveAttribute('stroke-width', '2')
  expect(svg()).toHaveClass('cc-icon')
  rerender(<Icon name="check" size={12} strokeWidth={1.5} />)
  expect(svg()).toHaveAttribute('height', '12')
  expect(svg()).toHaveAttribute('stroke-width', '1.5')
  expect(svg().querySelector('path')).toHaveAttribute('d', 'M5 12l5 5L20 7')
})
