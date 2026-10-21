import { describe, expect, test } from 'vitest'
import { dueBadge, dueGroups, laneTasks, olderDoneCount, openCount, projectsAlphabetical, statusCounts, waitingCount } from './counts.ts'
import { STATUSES } from './status.ts'
import { medianMs } from '../tests/perf.ts'
import { DAY, NOW, project, store, task, TODAY } from '../tests/store-builders.ts'

describe('performance', () => {
  test('all counts for 500 tasks and 50 projects take under 20 ms (AC 6)', () => {
    const projects = Array.from({ length: 50 }, (_, i) => project(`p${i}`, { name: `Project ${i}`, closedAt: i % 10 === 0 ? NOW : undefined }))
    const tasks = Array.from({ length: 500 }, (_, i) =>
      task({
        projectId: i % 5 === 0 ? undefined : `p${i % 50}`,
        status: STATUSES[i % 5],
        priority: (['none', 'low', 'medium', 'high'] as const)[i % 4],
        due: i % 3 === 0 ? `2026-10-${String(10 + (i % 20)).padStart(2, '0')}` : undefined,
        doneAt: i % 5 === 4 ? NOW - (i % 14) * DAY : undefined,
      }),
    )
    const s = store(projects, tasks)
    const all = () => {
      for (const p of projectsAlphabetical(s)) {
        openCount(s, p.id)
        statusCounts(s, { projectId: p.id }, NOW)
      }
      statusCounts(s, 'all', NOW)
      statusCounts(s, 'general', NOW)
      waitingCount(s)
      dueBadge(s, TODAY)
      dueGroups(s, 'all', TODAY)
      for (const st of STATUSES) laneTasks(s, { projectId: 'p1' }, st, { now: NOW })
      olderDoneCount(s, { projectId: 'p1' }, NOW)
    }
    expect(medianMs('all counts, 500 tasks and 50 projects', all)).toBeLessThan(20)
  })
})
