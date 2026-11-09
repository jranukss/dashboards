import { useEffect, useState } from 'react'
import type { MachineReport } from '../../shared/machine.ts'
import { checkMachine, fetchMachine } from '../data/api.ts'

const listeners = new Set<(report: MachineReport) => void>()

/** Check again (Settings → Machine): asks the server to re-run the checks and gives the new report to every reader, so the sidebar's status lines follow. */
export async function recheckMachine(): Promise<MachineReport> {
  const report = await checkMachine()
  listeners.forEach((listener) => listener(report))
  return report
}

/** The machine report, fetched when the reader mounts; undefined until it answers, and for good when the server does not. */
export function useMachineReport() {
  const [report, setReport] = useState<MachineReport>()
  useEffect(() => {
    let current = true
    fetchMachine().then((r) => current && setReport(r), () => {})
    const listener = (r: MachineReport) => setReport(r)
    listeners.add(listener)
    return () => {
      current = false
      listeners.delete(listener)
    }
  }, [])
  return report
}
