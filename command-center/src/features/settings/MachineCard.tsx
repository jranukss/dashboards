import { useState } from 'react'
import type { MachineReport, MachineRow } from '../../../shared/machine.ts'
import { Button } from '../../ds/atoms/Button'
import { Skeleton } from '../../ds/atoms/Skeleton'
import { recheckMachine } from '../../app/useMachineReport.ts'
import { toast } from '../toasts/useToast.ts'

const WORDS: Record<MachineRow['state'], string> = { found: 'Found', 'not-found': 'Not found', 'cant-read': "Can't read", 'not-installed': 'Not installed', pending: 'Not checked yet' }
const HOOK_WORDS: Partial<typeof WORDS> = { found: 'Installed', 'not-found': 'Not installed', 'cant-read': "Can't install" }
const DOTS: Record<MachineRow['state'], string> = {
  found: 'bg-status-done',
  'not-found': 'bg-status-pending',
  'cant-read': 'bg-status-waiting',
  'not-installed': 'bg-status-pending',
  pending: 'bg-status-pending',
}

/** The state as a word, never only a colour: hooks and the calendar have their own words for it. */
function stateWord(row: MachineRow): string {
  if (row.id === 'hooks') return HOOK_WORDS[row.state] ?? WORDS[row.state]
  if (row.id === 'calendar' && row.state === 'found') return 'Connected'
  if (row.id === 'claude-version') return ''
  return WORDS[row.state]
}

function Row({ row }: { row: MachineRow }) {
  const word = stateWord(row)
  const setBy = row.setBy && !row.reason.includes(row.setBy) ? `Set by ${row.setBy}` : undefined
  // A reason that starts with the state word ("Can't install: …") continues it instead of repeating it.
  const why = row.reason && row.reason !== word ? (word && row.reason.startsWith(word) ? row.reason.slice(word.length) : word ? ` ${row.reason}` : row.reason) : undefined
  return (
    <div className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)] gap-x-4 gap-y-1 max-sm:grid-cols-1">
      <dt className="small font-semibold">{row.label}</dt>
      <dd className="m-0 flex min-w-0 flex-col gap-0.5">
        <span className="small inline-flex items-center gap-2">
          <span className={`inline-block size-2 flex-none rounded-full ${DOTS[row.state]}`} aria-hidden="true" />
          <span>
            {word && <b>{word}</b>}
            {why && <span className="text-ink-2">{why}</span>}
          </span>
        </span>
        {row.path && <span className="cc-mono caption break-all text-muted">{row.path}</span>}
        {setBy && <span className="caption text-muted">{setBy}</span>}
        {row.note && <span className="caption text-ink-2">{row.note}</span>}
      </dd>
    </div>
  )
}

/** The Machine card (R-OS-5, R-OS-6): what was found on this computer, read-only, and Check again. */
export function MachineCard({ report }: { report: MachineReport | undefined }) {
  const [checking, setChecking] = useState(false)
  async function check() {
    setChecking(true)
    try {
      await recheckMachine()
    } catch {
      toast({ tone: 'warning', text: "Couldn't check again: Command Center's server isn't reachable." })
    } finally {
      setChecking(false)
    }
  }
  return (
    <section id="machine" tabIndex={-1} className="cc-card cc-panel scroll-mt-4" aria-labelledby="machine-heading" aria-busy={report ? undefined : 'true'}>
      <div className="cc-panel__head">
        <h2 id="machine-heading" className="cc-panel__title heading">Machine</h2>
        <Button variant="secondary" size="sm" icon="refresh" loading={checking} onClick={() => void check()}>Check again</Button>
      </div>
      {report ? (
        <dl className="m-0 flex flex-col gap-3">
          {report.rows.map((row) => (
            <Row key={row.id} row={row} />
          ))}
        </dl>
      ) : (
        <Skeleton lines={7} height={16} />
      )}
      <p className="cc-panel__foot caption">Locations are found when Command Center starts. Installed something since? Restart Command Center.</p>
    </section>
  )
}
