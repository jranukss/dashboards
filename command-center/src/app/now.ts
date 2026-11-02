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
