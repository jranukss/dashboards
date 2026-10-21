import { render } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { LiveDot } from './LiveDot'

const dot = (container: HTMLElement) => container.firstElementChild as HTMLElement

test('T03.02 LiveDot is a hidden, steady progress dot by default (negative: no pulse)', async () => {
  const { container } = render(<LiveDot />)
  expect(dot(container)).toHaveAttribute('aria-hidden', 'true')
  expect(dot(container)).toHaveClass('cc-live', 'cc-live--progress')
  expect(dot(container)).not.toHaveClass('cc-live--pulse')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 LiveDot waiting with pulse gets the pulse class', () => {
  const { container } = render(<LiveDot tone="waiting" pulse />)
  expect(dot(container)).toHaveClass('cc-live--waiting', 'cc-live--pulse')
})

test('T03.02 a re-render with the same props keeps the same element, so the pulse does not restart', () => {
  const { container, rerender } = render(<LiveDot pulse />)
  const first = dot(container)
  rerender(<LiveDot pulse className="x" />)
  rerender(<LiveDot pulse />)
  expect(dot(container)).toBe(first)
})

test('T03.02 a new key remounts the dot so the pulses replay', () => {
  const { container, rerender } = render(<LiveDot key="a" pulse />)
  const first = dot(container)
  rerender(<LiveDot key="b" pulse />)
  expect(dot(container)).not.toBe(first)
})
