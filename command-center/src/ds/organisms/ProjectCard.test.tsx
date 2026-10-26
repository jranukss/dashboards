import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { ProjectCard } from './ProjectCard'

test('T03.07 ProjectCard is a link named by its visible text in order: name, folder, summary; it has no aria-label (WCAG 2.5.3)', async () => {
  const { container } = render(<ProjectCard name="Playground" color="green" path="Documents\playground" href="/p/playground" counts={{ pending: 2, progress: 1, waiting: 1, review: 4, done: 9 }} />)
  const link = screen.getByRole('link', { name: 'Playground Documents\\playground 1 in progress · 1 waiting for you · 4 in review · 2 pending' })
  expect(link).toHaveAttribute('href', '/p/playground')
  expect(link).toHaveClass('cc-focus')
  expect(link).not.toHaveAttribute('aria-label')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.07 ProjectCard hides the status bar from the name because the summary says the same in words', () => {
  const { container } = render(<ProjectCard name="Playground" href="/p" counts={{ progress: 2, done: 9 }} />)
  expect(screen.queryByRole('img')).toBeNull()
  expect(container.querySelector('.cc-bar')).not.toBeNull()
  expect(screen.getByRole('link')).toHaveAccessibleName('Playground 2 in progress')
})

test('T03.07 ProjectCard says "No tasks yet" when it never had a task, and "All done" when it did and none is open (Q-028)', () => {
  const never = render(<ProjectCard name="Fresh" href="/p/fresh" counts={{}} />)
  expect(screen.getByRole('link', { name: 'Fresh No tasks yet' })).toBeInTheDocument()
  never.unmount()
  const done = render(<ProjectCard name="Shipped" href="/p/shipped" counts={{ done: 7 }} />)
  expect(screen.getByRole('link', { name: 'Shipped All done' })).toBeInTheDocument()
  expect(done.container.querySelector('.cc-proj__summary')).toHaveClass('cc-proj__summary--quiet')
  done.unmount()
  render(<ProjectCard name="Cleared" href="/p/cleared" counts={{}} hadTasks />)
  expect(screen.getByRole('link', { name: 'Cleared All done' })).toBeInTheDocument()
})

test('T03.07 ProjectCard summary overrides the built text, and the name follows it', () => {
  render(<ProjectCard name="Acme" href="/p/acme" counts={{ progress: 1 }} summary="Claude is working" />)
  expect(screen.getByRole('link', { name: 'Acme Claude is working' })).toBeInTheDocument()
})

test('T03.07 ProjectCard without href is not a link (negative)', () => {
  render(<ProjectCard name="Acme" counts={{ progress: 1 }} />)
  expect(screen.queryByRole('link')).toBeNull()
})

test('T03.07 ProjectCard shows the last two folders and the full path as the tooltip', () => {
  render(<ProjectCard name="Playground" path="Documents\playground" fullPath="C:\Users\Juan\Documents\playground" href="/p" counts={{ review: 1 }} />)
  const path = screen.getByText('Documents\\playground')
  expect(path).toHaveAttribute('title', 'C:\\Users\\Juan\\Documents\\playground')
  expect(path).toHaveClass('cc-proj__path')
})

test('T03.07 ProjectCard loading is a busy skeleton with no link and no text (negative)', async () => {
  const { container } = render(<ProjectCard loading name="Acme" href="/p/acme" counts={{ progress: 3 }} />)
  expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
  expect(screen.queryByRole('link')).toBeNull()
  expect(container.querySelector('.cc-skel')).not.toBeNull()
  expect(container.textContent).toBe('')
  expect(await axe(container)).toHaveNoViolations()
})
