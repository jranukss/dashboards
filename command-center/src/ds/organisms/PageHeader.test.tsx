import { render, screen, within } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { Button } from '../atoms/Button'
import { PageHeader } from './PageHeader'

test('T03.07 PageHeader has one h1, and the breadcrumb is a nav with an ol whose last item has aria-current="page" (AC 5)', async () => {
  const { container } = render(<PageHeader title="Playground" color="green" crumbs={[{ label: 'Home', href: '/' }, { label: 'Projects', href: '/p' }, { label: 'Playground' }]} />)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Playground')
  const nav = screen.getByRole('navigation', { name: 'Breadcrumb' })
  const list = within(nav).getByRole('list')
  expect(list.tagName).toBe('OL')
  const items = within(list).getAllByRole('listitem')
  expect(items).toHaveLength(3)
  expect(items[2].querySelector('[aria-current="page"]')).toHaveTextContent('Playground')
  expect(container.querySelectorAll('[aria-current]')).toHaveLength(1)
  expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.07 PageHeader: the last crumb is never a link even when it has an href (negative)', () => {
  render(<PageHeader title="Playground" crumbs={[{ label: 'Home', href: '/' }, { label: 'Playground', href: '/p/playground' }]} />)
  expect(screen.queryByRole('link', { name: 'Playground' })).toBeNull()
  expect(screen.getByText('Playground', { selector: 'span' })).toHaveAttribute('aria-current', 'page')
})

test('T03.07 PageHeader without crumbs has no breadcrumb nav', () => {
  render(<PageHeader title="Settings" />)
  expect(screen.queryByRole('navigation')).toBeNull()
})

test('T03.07 PageHeader project mark is hidden from assistive tech, and faded dims the mark and the title', () => {
  const { container, rerender } = render(<PageHeader title="Old project" color="teal" />)
  const mark = container.querySelector('.cc-head__mark')!
  expect(mark).toHaveAttribute('aria-hidden', 'true')
  expect(mark).toHaveStyle({ background: 'var(--project-teal)', opacity: '1' })
  rerender(<PageHeader title="Old project" color="teal" faded />)
  expect(container.querySelector('.cc-head__mark')).toHaveStyle({ opacity: '0.45' })
  expect(screen.getByRole('heading', { level: 1 })).toHaveClass('cc-head__title--faded')
  expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName('Old project')
})

test('T03.07 PageHeader without a colour has no mark, and xl uses the larger display style', () => {
  const { container } = render(<PageHeader title="Home" size="xl" />)
  expect(container.querySelector('.cc-head__mark')).toBeNull()
  expect(screen.getByRole('heading', { level: 1 })).toHaveClass('display-xl')
})

test('T03.07 PageHeader renders eyebrow, meta and the actions it is given, and nothing for the ones it is not', () => {
  const { container, rerender } = render(<PageHeader title="Playground" eyebrow="Project" meta={<span>Saved</span>} actions={<Button>Add task</Button>} />)
  expect(container.querySelector('.cc-head__eyebrow')).toHaveTextContent('Project')
  expect(container.querySelector('.cc-head__meta')).toHaveTextContent('Saved')
  expect(screen.getByRole('button', { name: 'Add task' })).toBeInTheDocument()
  rerender(<PageHeader title="Playground" />)
  expect(container.querySelector('.cc-head__eyebrow')).toBeNull()
  expect(container.querySelector('.cc-head__meta')).toBeNull()
  expect(container.querySelector('.cc-head__actions')).toBeNull()
})

test('T03.17 PageHeader puts actions before meta in the DOM so Tab reaches them first (TR-013)', () => {
  const { container } = render(
    <PageHeader title="Playground" crumbs={[{ label: 'Home', href: '/' }, { label: 'Playground' }]} eyebrow="Project"
      meta={<a href="/claude-md">CLAUDE.md</a>} actions={<><Button>Add task</Button><Button variant="secondary">Archive project</Button></>} />,
  )
  const order = [...container.querySelectorAll('a, button')].map((el) => el.textContent)
  expect(order).toEqual(['Home', 'Add task', 'Archive project', 'CLAUDE.md'])
  const head = container.querySelector('header')!
  expect([...head.children].map((c) => c.className.split(' ')[0])).toEqual(['cc-head__crumb', 'cc-head__eyebrow', 'cc-head__title', 'cc-head__actions', 'cc-head__meta'])
  expect(container.querySelector('.cc-head__main')).toBeNull()
})

test('T03.07 PageHeader long path: the meta keeps the full text in a tooltip', () => {
  const path = 'C:\\Users\\Juan Ramirez\\Documents\\clients\\acme-portal\\services\\billing\\command-center-playground'
  render(<PageHeader title="Playground" meta={<span className="cc-head__path mono" title={path}>{path}</span>} />)
  expect(screen.getByTitle(path)).toHaveClass('cc-head__path')
})
