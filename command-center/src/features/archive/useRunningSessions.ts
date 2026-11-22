import { useEffect, useState } from 'react'
import { fetchRunningSessions } from '../../data/sessions.ts'

/** How many Claude sessions archiving or deleting the project stops, asked of the server when the dialog opens. 0 until it answers, and when it cannot. */
export function useRunningSessions(projectId: string): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    let current = true
    void fetchRunningSessions(projectId).then((reply) => {
      if (current && reply.ok) setCount(reply.count)
    })
    return () => {
      current = false
    }
  }, [projectId])
  return count
}
