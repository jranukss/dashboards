import type { Task } from '../../../shared/model.ts'
import { useLane } from '../../data/cache.ts'

/** Every task of a project, Done included. For counts: use the board's lanes to show cards. */
export function useProjectTasks(projectId: string): readonly Task[] {
  const scope = { projectId }
  return [
    ...useLane(scope, 'pending'),
    ...useLane(scope, 'progress'),
    ...useLane(scope, 'waiting'),
    ...useLane(scope, 'review'),
    ...useLane(scope, 'done', { showOlder: true }),
  ]
}
