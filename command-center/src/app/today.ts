import { useEffect, useState } from 'react'
import { isoDate } from '../../shared/dates.ts'

/** Today's local date (YYYY-MM-DD). It changes at midnight, and when the tab wakes up, without a reload. */
export function useToday(): string {
  const [today, setToday] = useState(() => isoDate(new Date()))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timer)
      const now = new Date()
      setToday(isoDate(now))
      timer = setTimeout(update, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime())
    }
    update()
    window.addEventListener('focus', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', update)
    }
  }, [])
  return today
}
