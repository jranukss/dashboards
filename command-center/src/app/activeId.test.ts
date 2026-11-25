import { expect, it } from 'vitest'
import { activeId } from './activeId.ts'

it.each([
  ['/', 'home'],
  ['/due', 'due'],
  ['/general', 'general'],
  ['/conversations', 'conversations'],
  ['/conversations/new', 'conversations'],
  ['/notebooks/weekly-sync', 'weekly-sync'],
  ['/settings', 'settings'],
  ['/projects/p-playground', 'p-playground'],
  ['/projects/p-playground/context', 'p-playground'],
  ['/projects/p-playground/sessions', 'p-playground'],
  ['/projects/p-playground/', 'p-playground'],
  ['/due/', 'due'],
])('%s is the %s row', (path, id) => {
  expect(activeId(path)).toBe(id)
})

it('an unknown path has no active id; / is Home', () => {
  expect(activeId('/nope')).toBeUndefined()
  expect(activeId('/')).toBe('home')
})

it('has no row for a path the app does not know', () => {
  expect(activeId('/nowhere')).toBeUndefined()
})
