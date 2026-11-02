import { useEffect, useState } from 'react'
import type { MachineReport } from '../../shared/machine.ts'
import { fetchMachine } from '../data/api.ts'

/** The machine report, fetched once; undefined until it answers, and for good when the server does not. */
export function useMachineReport() {
  const [report, setReport] = useState<MachineReport>()
  useEffect(() => {
    let current = true
    fetchMachine().then((r) => current && setReport(r), () => {})
    return () => {
      current = false
    }
  }, [])
  return report
}
