import { useCallback } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'

/** The history entry that opened a drawer carries this, so closing it can go Back instead of stacking another entry. */
const OPENED_HERE = 'ccDrawerOpened'

/** The drawer is the `?task=<id>` search param (architecture §6): Back closes it and a link reopens it. */
export const TASK_PARAM = 'task'

/** Opens a task's drawer over the current page. Opening adds a history entry, so the browser's Back button closes it. */
export function useOpenTask() {
  const [, setParams] = useSearchParams()
  return useCallback(
    (id: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          next.set(TASK_PARAM, id)
          return next
        },
        { state: { [OPENED_HERE]: true } },
      ),
    [setParams],
  )
}

/** Closes the open drawer: Back when this tab opened it, else the same page without `?task` (a link or a reload opened it). */
export function useCloseTask() {
  const navigate = useNavigate()
  const [, setParams] = useSearchParams()
  const state = useLocation().state as Record<string, unknown> | null
  return useCallback(() => {
    if (state?.[OPENED_HERE]) {
      navigate(-1)
      return
    }
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete(TASK_PARAM)
        return next
      },
      { replace: true },
    )
  }, [navigate, setParams, state])
}
