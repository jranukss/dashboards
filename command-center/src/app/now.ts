import { useEffect, useState } from 'react'

/**
 * The time now, refreshed every minute, so "6 min" on a card keeps counting. `moments` (epoch ms) are times the screen
 * changes at, such as a launch's 2 minutes: it is refreshed at each one too, not up to a minute late.
 */
export function useNow(moments: readonly number[] = []): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const key = moments.join(',')
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      const at = Date.now()
      const upcoming = key ? key.split(',').map(Number).filter((m) => m > at) : []
      if (!upcoming.length) return
      timer = setTimeout(() => {
        setNow(Date.now())
        schedule()
      }, Math.min(...upcoming) - at)
    }
    schedule()
    return () => clearTimeout(timer)
  }, [key])
  return now
}

/** The current time as a Date, refreshed on every minute change (and when the tab wakes), so a clock reads right to the minute. */
export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timer)
      const at = new Date()
      setNow(at)
      timer = setTimeout(update, 60_000 - (at.getSeconds() * 1000 + at.getMilliseconds()))
    }
    update()
    window.addEventListener('focus', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', update)
    }
  }, [])
  return now
}
