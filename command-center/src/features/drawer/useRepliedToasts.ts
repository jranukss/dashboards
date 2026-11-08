import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { cache } from '../../data/cache.ts'
import { toast } from '../toasts/useToast.ts'
import { TASK_PARAM, useOpenTask } from './useOpenTask.ts'

/** Claude replied in a general task's conversation while its drawer is not open: a toast offers to open it (flows/general-task-conversation.md step 3). */
export function useRepliedToasts() {
  const openTask = useOpenTask()
  const shown = useSearchParams()[0].get(TASK_PARAM)
  const latest = useRef({ shown, openTask })
  useEffect(() => {
    latest.current = { shown, openTask }
  })

  useEffect(
    () =>
      cache.onReplied((message) => {
        const id = message.taskId
        if (typeof id !== 'string' || id === latest.current.shown) return
        const task = cache.task(id)
        if (!task) return
        toast({ tone: 'info', text: `Claude replied about “${task.title}”`, action: { label: 'Open', run: () => latest.current.openTask(id, { atConversation: true }) } })
      }),
    [],
  )
}
