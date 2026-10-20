import { render } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { projectColors } from '../model'
import { ColorDot } from './ColorDot'

const dot = (container: HTMLElement) => container.firstElementChild as HTMLElement

test.each(projectColors)('T03.02 ColorDot %s uses its project token and is hidden', async (color) => {
  const { container } = render(<ColorDot color={color} />)
  expect(dot(container)).toHaveAttribute('aria-hidden', 'true')
  expect(dot(container)).toHaveClass('cc-dot')
  expect(dot(container).style.background).toBe(`var(--project-${color})`)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 ColorDot is cobalt and 10 px by default, and takes a size', () => {
  const { container, rerender } = render(<ColorDot />)
  expect(dot(container).style.background).toBe('var(--project-cobalt)')
  expect(dot(container).style.width).toBe('10px')
  expect(dot(container).style.opacity).toBe('1')
  rerender(<ColorDot size={12} />)
  expect(dot(container).style.height).toBe('12px')
})

test('T03.02 a faded ColorDot is for archived projects', () => {
  const { container } = render(<ColorDot color="teal" faded />)
  expect(dot(container).style.opacity).toBe('0.45')
})

test('T03.02 a CSS colour that is not a project name is used as given', () => {
  const { container } = render(<ColorDot color="var(--status-done)" />)
  expect(dot(container).style.background).toBe('var(--status-done)')
})
