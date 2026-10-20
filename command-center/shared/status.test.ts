import { describe, expect, test } from 'vitest'
import { GENERAL_LANES, PROJECT_LANES, STATUSES, STATUS_LABEL, isStatus, lanesFor } from './status.ts'

describe('status', () => {
  test('five keys in lane order with their labels', () => {
    expect(STATUSES).toEqual(['pending', 'progress', 'waiting', 'review', 'done'])
    expect(STATUSES.map((s) => STATUS_LABEL[s])).toEqual(['Pending', 'In progress', 'Waiting for you', 'In review', 'Done'])
  })

  test('project boards have five lanes, general tasks three', () => {
    expect(PROJECT_LANES).toEqual(['pending', 'progress', 'waiting', 'review', 'done'])
    expect(GENERAL_LANES).toEqual(['pending', 'progress', 'done'])
    expect(lanesFor({ projectId: 'p_1' })).toBe(PROJECT_LANES)
    expect(lanesFor({})).toBe(GENERAL_LANES)
  })

  test('isStatus accepts only the five keys', () => {
    expect(isStatus('review')).toBe(true)
    expect(isStatus('in_progress')).toBe(false)
    expect(isStatus(undefined)).toBe(false)
  })
})
