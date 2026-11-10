import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project, Task } from '../../shared/model.ts'
import { project, task } from '../../tests/store-builders.ts'
import { DueDates } from './DueDates.tsx'

const EMPTY = 'No open tasks without a due date.'
let tasks: Task[] = []
const acme: Project = project('p-acme', { name: 'Acme Portal' })

vi.mock('../data/cache.ts', () => ({
  useLoaded: () => true,
  useProjects: () => ({ active: [acme], archived: [] }),
  useTasks: () => tasks,
}))

beforeEach(() => {
  tasks = []
})

const renderPage = () =>
  render(
    <MemoryRouter>
      <DueDates />
    </MemoryRouter>,
  )

describe('DueDates No due date', () => {
  it('T13.08 an open empty No due date shows the empty line (AC 7)', async () => {
    tasks = [task({ projectId: 'p-acme', due: '2030-01-01' })]
    renderPage()
    expect(screen.queryByText(EMPTY)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /^No due date/ }))
    expect(screen.getByText(EMPTY)).toBeVisible()
  })

  it('T13.08 a non-empty one lists the tasks and shows no line (AC 7 negative)', async () => {
    tasks = [task({ projectId: 'p-acme', title: 'Undated one' })]
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: /^No due date/ }))
    expect(screen.getByText('Undated one')).toBeVisible()
    expect(screen.queryByText(EMPTY)).toBeNull()
  })
})
