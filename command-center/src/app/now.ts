import { useEffect, useState } from 'react'

/** The time now, refreshed every minute, so "6 min" on a card keeps counting. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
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
