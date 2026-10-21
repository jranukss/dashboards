import { expect, test } from 'vitest'
import { cx, projectColor, statusColor } from './model'

test('T03.02 projectColor maps names to tokens, passes CSS colours through and defaults to cobalt', () => {
  expect(projectColor('rose')).toBe('var(--project-rose)')
  expect(projectColor('#123456')).toBe('#123456')
  expect(projectColor()).toBe('var(--project-cobalt)')
})

test('T03.02 statusColor falls back to pending for an unknown status', () => {
  expect(statusColor('waiting')).toBe('var(--status-waiting)')
  expect(statusColor('paused')).toBe('var(--status-pending)')
})

test('T03.02 cx keeps only the truthy class names', () => {
  expect(cx('a', false, null, undefined, '', 'b')).toBe('a b')
})
