import { describe, expect, it } from 'vitest'
import { project, task } from '../../../tests/store-builders.ts'
import { dueText, examples, pathFor, previewOf, toAction } from './commandBarView.ts'
import type { Lookup } from './commandBarView.ts'

const dash = project('p-dash', { name: 'Dashboards' })
const fix = task({ id: 't-1', title: 'Fix login copy', projectId: 'p-dash' })
const lookup: Lookup = { project: (id) => (id === 'p-dash' ? dash : undefined), task: (id) => (id === 't-1' ? fix : undefined) }

describe('T11.02 command bar wording', () => {
  it('T11.02 the footer hint is the primary label with its first letter in lower case', () => {
    expect(toAction('Add task')).toBe('add task')
    expect(toAction('Move to Done')).toBe('move to Done')
    expect(toAction('Send to the Assistant')).toBe('send to the Assistant')
  })

  it('T11.02 an add_task proposal shows Title, Project and Due, and No project when it names none', () => {
    const full = previewOf({ action: 'add_task', title: 'Hook up calendar', projectId: 'p-dash', due: '2026-10-23' }, lookup)
    expect(full?.primary).toBe('Add task')
    expect(full?.rows).toEqual([
      { term: 'Title', kind: 'strong', text: 'Hook up calendar' },
      { term: 'Project', kind: 'project', text: 'Dashboards', color: 'cobalt' },
      { term: 'Due', kind: 'mono', text: 'Fri, Oct 23' },
    ])
    expect(previewOf({ action: 'add_task', title: 'A' }, lookup)?.rows[1]).toEqual({ term: 'Project', kind: 'text', text: 'No project (general)' })
  })

  it('T11.02 a proposal about a project or task that is gone has no preview', () => {
    expect(previewOf({ action: 'add_task', title: 'A', projectId: 'p-gone' }, lookup)).toBeUndefined()
    expect(previewOf({ action: 'open', target: 'p-gone' }, lookup)).toBeUndefined()
    expect(previewOf({ action: 'move', taskIds: ['t-x'], status: 'done' }, lookup, undefined)).toBeUndefined()
  })

  it('T16.05 a new_session proposal shows its project, and has no preview once the project is gone or archived', () => {
    const preview = previewOf({ action: 'new_session', projectId: 'p-dash' }, lookup)
    expect(preview?.primary).toBe('New session')
    expect(preview?.rows).toEqual([{ term: 'Project', kind: 'project', text: 'Dashboards', color: 'cobalt' }])
    expect(previewOf({ action: 'new_session', projectId: 'p-gone' }, lookup)).toBeUndefined()
    const archived: Lookup = { ...lookup, project: () => ({ ...dash, closedAt: 1 }) }
    expect(previewOf({ action: 'new_session', projectId: 'p-dash' }, archived)).toBeUndefined()
  })

  it('T11.02 labels for each action', () => {
    expect(previewOf({ action: 'move', taskIds: ['t-1'], status: 'done' }, lookup, fix)?.primary).toBe('Move to Done')
    expect(previewOf({ action: 'start_in_claude', taskIds: ['t-1'] }, lookup, fix)?.primary).toBe('Start in Claude')
    expect(previewOf({ action: 'note', text: 'x' }, lookup)?.primary).toBe('Send to the Assistant')
    expect(previewOf({ action: 'talk_about', title: 'x' }, lookup)?.primary).toBe('Start conversation')
    expect(previewOf({ action: 'open', target: 'due' }, lookup)?.primary).toBe('Go to Due dates')
    expect(previewOf({ action: 'open', target: 'p-dash' }, lookup)?.primary).toBe('Go to Dashboards')
  })

  it('T11.02 open goes to the page or the project', () => {
    expect(pathFor('weekly')).toBe('/notebooks/weekly-sync')
    expect(pathFor('home')).toBe('/')
    expect(pathFor('p-dash')).toBe('/projects/p-dash')
    // Names from the object's prototype are not pages.
    expect(pathFor('constructor')).toBe('/projects/constructor')
    expect(previewOf({ action: 'open', target: 'toString' }, lookup)).toBeUndefined()
  })

  it('T11.02 examples use the projects and tasks Juan has', () => {
    expect(examples([dash], [fix])).toEqual(['add a task to Dashboards: hook up calendar, due Friday', 'start “Fix login copy” in Claude', 'move “Fix login copy” to done', 'open Dashboards', 'sync: initech pushed the kickoff to nov'])
    expect(examples([], [])).toEqual(['add a task: hook up calendar, due Friday', 'sync: initech pushed the kickoff to nov'])
    expect(dueText('2026-10-23')).toBe('Fri, Oct 23')
  })
})
