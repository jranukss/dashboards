import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { StatusBar } from './StatusBar'

test('T03.05 StatusBar is an image named from the counts, with segments in status order at 20% and 80%', async () => {
  const { container } = render(<StatusBar counts={{ review: 4, progress: 1 }} />)
  const bar = screen.getByRole('img', { name: '1 in progress, 4 in review' })
  const segs = Array.from(bar.querySelectorAll<HTMLElement>('.cc-bar__seg'))
  expect(segs.map((s) => s.style.width)).toEqual(['20%', '80%'])
  expect(segs[0].style.background).toBe('var(--status-progress)')
  expect(segs[1].style.background).toBe('var(--status-review)')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 StatusBar with no tasks draws no segment and says "No tasks" (negative)', async () => {
  const { container } = render(<StatusBar counts={{ pending: 0, done: 0 }} />)
  expect(screen.getByRole('img', { name: 'No tasks' })).toBeInTheDocument()
  expect(container.querySelector('.cc-bar__seg')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 StatusBar lg is taller, and a given label replaces the built one', () => {
  render(<StatusBar size="lg" counts={{ done: 2 }} label="2 done this week" />)
  const bar = screen.getByRole('img', { name: '2 done this week' })
  expect(bar).toHaveClass('cc-bar--lg')
  expect(bar.querySelectorAll('.cc-bar__seg')).toHaveLength(1)
})

test('T03.05 StatusBar names every status in order', () => {
  render(<StatusBar counts={{ done: 6, pending: 3, waiting: 1, progress: 2, review: 4 }} />)
  expect(screen.getByRole('img', { name: '3 pending, 2 in progress, 1 waiting for you, 4 in review, 6 done' })).toBeInTheDocument()
})
