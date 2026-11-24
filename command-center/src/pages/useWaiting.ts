import { useMemo } from 'react'
import { waitingForJuan } from '../../shared/counts.ts'
import { useProjects, useSessions, useTasks } from '../data/cache.ts'

/** What waits for Juan: Home's header, the Waiting panel and its count all read this one result (product/v2/sessions.md rule 11). */
export function useWaiting(): ReturnType<typeof waitingForJuan> {
  const tasks = useTasks()
  const { active } = useProjects()
  const sessions = useSessions()
  return useMemo(() => waitingForJuan({ projects: active, tasks, sessions }), [active, tasks, sessions])
}
