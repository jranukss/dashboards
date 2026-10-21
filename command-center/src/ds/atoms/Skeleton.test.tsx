import { render } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { Skeleton } from './Skeleton'

const bars = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLElement>('.cc-skel__bar'))

test('T03.03 Skeleton is one hidden, empty, full-width bar, 12 px tall, by default', async () => {
  const { container } = render(
    <div aria-busy="true">
      <Skeleton />
    </div>,
  )
  const skel = container.querySelector('.cc-skel')!
  expect(skel).toHaveAttribute('aria-hidden', 'true')
  expect(skel.textContent).toBe('')
  expect(bars(container)).toHaveLength(1)
  expect(bars(container)[0].style.width).toBe('100%')
  expect(bars(container)[0].style.height).toBe('12px')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.03 a Skeleton with several lines makes the last one 60% wide', () => {
  const { container } = render(<Skeleton lines={3} height={14} width={200} />)
  expect(bars(container).map((b) => [b.style.width, b.style.height])).toEqual([
    ['200px', '14px'],
    ['200px', '14px'],
    ['60%', '14px'],
  ])
})

test('T03.03 Skeleton width and height take CSS strings, and the class name is added', () => {
  const { container } = render(<Skeleton width="40%" height="1rem" className="x" />)
  expect(container.firstElementChild).toHaveClass('cc-skel', 'x')
  expect(bars(container)[0].style.width).toBe('40%')
  expect(bars(container)[0].style.height).toBe('1rem')
})

test('T03.03 Skeleton falls back like bundle.js: lines 0 is one bar, width and height 0 use the defaults (CRT03.03-03)', () => {
  const { container } = render(<Skeleton lines={0} width={0} height={0} />)
  expect(bars(container)).toHaveLength(1)
  expect(bars(container)[0].style.width).toBe('100%')
  expect(bars(container)[0].style.height).toBe('12px')
})
