import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Tabs } from './Tabs'

const links = [
  { id: 'board', label: 'Board', count: 5, href: '#/p/playground' },
  { id: 'context', label: 'Context', href: '#/p/playground/context' },
]

test('T03.11 link names start with the visible label; Tabs with hrefs are a nav of links with aria-current', async () => {
  const { container } = render(<Tabs tabs={links} active="board" label="Project sections" />)
  const nav = screen.getByRole('navigation', { name: 'Project sections' })
  expect(nav).toHaveClass('cc-tabs')
  expect(screen.getByRole('link', { name: 'Board 5 open tasks' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Context' })).not.toHaveAttribute('aria-current')
  expect(screen.queryByRole('tablist')).toBeNull()
  expect(screen.getByText('5', { selector: '.cc-tab__count' })).not.toHaveAttribute('aria-hidden')
  const context = screen.getByRole('link', { name: 'Context' })
  expect(context.querySelector('.cc-sr')).toBeNull()
  expect(context).toHaveTextContent(/^Context$/)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.04 a count can say what it counts', () => {
  render(<Tabs tabs={[{ id: 'a', label: 'Waiting', count: 2, countLabel: 'questions', href: '#a' }]} active="a" />)
  expect(screen.getByRole('link', { name: 'Waiting 2 questions' })).toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument()
})

test('T03.04 clicking a link tab reports it and moves aria-current when uncontrolled', async () => {
  const onChange = vi.fn()
  render(<Tabs tabs={links} onChange={onChange} />)
  expect(screen.getByRole('link', { name: 'Board 5 open tasks' })).toHaveAttribute('aria-current', 'page')
  await userEvent.click(screen.getByRole('link', { name: 'Context' }))
  expect(onChange).toHaveBeenCalledWith('context')
  expect(screen.getByRole('link', { name: 'Context' })).toHaveAttribute('aria-current', 'page')
})

const plain = [
  { id: 'one', label: 'One' },
  { id: 'two', label: 'Two', count: 3 },
  { id: 'three', label: 'Three' },
]

test('T03.04 Tabs without hrefs are a tablist with one Tab stop; arrows, Home and End move and select', async () => {
  const onChange = vi.fn()
  const { container } = render(
    <>
      <button>before</button>
      <Tabs tabs={plain} active="two" label="Views" onChange={onChange} />
      <button>after</button>
    </>,
  )
  expect(screen.getByRole('tablist', { name: 'Views' })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Two 3 open tasks' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getAllByRole('tab').map((t) => t.getAttribute('tabindex'))).toEqual(['-1', '0', '-1'])
  await userEvent.tab()
  await userEvent.tab()
  expect(screen.getByRole('tab', { name: /Two/ })).toHaveFocus()
  await userEvent.keyboard('{ArrowRight}')
  expect(screen.getByRole('tab', { name: 'Three' })).toHaveFocus()
  expect(onChange).toHaveBeenLastCalledWith('three')
  await userEvent.keyboard('{Home}')
  expect(onChange).toHaveBeenLastCalledWith('one')
  await userEvent.keyboard('{ArrowLeft}')
  expect(onChange).toHaveBeenLastCalledWith('three')
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'after' })).toHaveFocus()
  expect(await axe(container)).toHaveNoViolations()
})
