import { describe, expect, it } from 'vitest'
import { project, task } from '../../tests/store-builders.ts'
import { DUE_GROUPS, dueRowProps, filterOptions, filterScope, noResultsText } from './dueView.ts'

const TODAY = new Date(2026, 9, 20)
const dash = project('p-dash', { name: 'Dashboards', color: 'violet' })

describe('dueView', () => {
  it('lists the groups in page order with their empty lines (Q-009)', () => {
    expect(DUE_GROUPS.map((g) => g.label)).toEqual(['Overdue', 'Today', 'Tomorrow', 'Next 7 days', 'Later'])
    expect(DUE_GROUPS.map((g) => g.empty)).toEqual(['Nothing overdue.', 'Nothing due today.', 'Nothing due tomorrow.', 'Nothing else due in the next 7 days.', 'Nothing later.'])
  })

  it('builds a late row: day, "Oct · Mon", "1 d late" in red, and the date in words (AC 1)', () => {
    const props = dueRowProps(task({ title: 'Renew', due: '2026-10-19' }), dash, TODAY)
    expect(props).toMatchObject({ title: 'Renew', day: '19', month: 'Oct · Mon', fullDate: 'Mon, Oct 19', relative: '1 d late', late: true, project: { name: 'Dashboards', color: 'violet' } })
  })

  it('a task due today is not late, and one due in 7 days reads "in 7 d"', () => {
    expect(dueRowProps(task({ due: '2026-10-20' }), undefined, TODAY)).toMatchObject({ relative: 'today', late: false })
    expect(dueRowProps(task({ due: '2026-10-27' }), undefined, TODAY)).toMatchObject({ relative: 'in 7 d', late: false })
  })

  it('a task without a date has no date block, relative or late flag', () => {
    const props = dueRowProps(task({ title: 'Someday', status: 'waiting' }), undefined, TODAY)
    expect(props).toEqual({ title: 'Someday', status: 'waiting' })
  })

  it('offers All tasks, General tasks, then the projects as given (Q-011)', () => {
    expect(filterOptions([dash]).map((o) => o.label)).toEqual(['All tasks', 'General tasks', 'Dashboards'])
  })

  it('maps a filter value to a scope, and an archived or deleted project back to All tasks', () => {
    expect(filterScope('general', [dash])).toEqual({ scope: 'general', value: 'general' })
    expect(filterScope('p-dash', [dash])).toEqual({ scope: { projectId: 'p-dash' }, value: 'p-dash' })
    expect(filterScope('p-gone', [dash])).toEqual({ scope: 'all', value: 'all' })
  })

  it('words the no-results line', () => {
    expect(noResultsText('General tasks')).toBe('No open tasks with a due date in General tasks.')
  })
})
