import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { Tag } from './Tag'

test('T03.02 Tag is neutral, non-interactive text by default', async () => {
  const { container } = render(<Tag>General task</Tag>)
  const tag = container.firstElementChild!
  expect(tag).toHaveClass('cc-tag', 'caption', 'cc-tag--neutral')
  expect(tag.querySelector('svg')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.getByText('General task')).toHaveClass('cc-tag__text')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 the claude tone shows the hidden spark icon', async () => {
  const { container } = render(<Tag tone="claude">Claude</Tag>)
  const svg = container.querySelector('svg')!
  expect(container.firstElementChild).toHaveClass('cc-tag--claude')
  expect(svg).toHaveAttribute('aria-hidden', 'true')
  expect(svg).toHaveAttribute('width', '12')
  expect(svg.querySelector('path')?.getAttribute('d')).toMatch(/^M12 3v4/)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 outline mono for file names, accent, a given icon and the title tooltip', () => {
  const { container } = render(
    <>
      <Tag tone="outline" mono title="CLAUDE.md">CLAUDE.md</Tag>
      <Tag tone="accent" icon="calendar">Due Tuesday · in 3 days</Tag>
    </>,
  )
  const [file, due] = Array.from(container.children)
  expect(file).toHaveClass('cc-tag--outline', 'cc-tag--mono')
  expect(file).toHaveAttribute('title', 'CLAUDE.md')
  expect(due).toHaveClass('cc-tag--accent')
  expect(due.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
})

test('T03.02 a Tag that must act is wrapped in a link named for the destination', async () => {
  const { container } = render(
    <a href="#context" aria-label="Create CLAUDE.md">
      <Tag tone="outline" mono>CLAUDE.md</Tag>
    </a>,
  )
  expect(screen.getByRole('link', { name: 'Create CLAUDE.md' })).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.13 the icon is fixed and the text is the part that is cut, with the full text in title (AC 1)', () => {
  const full = 'Due Tuesday 27 October 2026 · in 3 days · reminder at 9:00'
  const { container } = render(<Tag tone="accent" icon="calendar" title={full}>{full}</Tag>)
  const tag = container.firstElementChild!
  expect(tag).toHaveAttribute('title', full)
  expect(tag.querySelector('svg')).toHaveClass('cc-icon')
  expect(tag.querySelector('.cc-tag__text')).toHaveTextContent(full)
  expect(tag.querySelector('svg')?.parentElement).toBe(tag)
})
