import { useCallback, useEffect, useState } from 'react'
import type { HostInfo } from '../../../shared/host.ts'
import type { MachineReport, MachineRow } from '../../../shared/machine.ts'
import { Button } from '../../ds/atoms/Button'
import { Skeleton } from '../../ds/atoms/Skeleton'
import { recheckMachine } from '../../app/useMachineReport.ts'
import { fetchHost } from '../../data/api.ts'
import { helperBridge } from '../helper/bridge.ts'
import { askQuitAndStop, useQuitAndStop } from '../helper/quitAndStop.ts'
import { RestartHelperDialog } from '../helper/RestartHelperDialog.tsx'
import { useHelperRestart } from '../helper/useHelperRestart.ts'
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

/** HH:MM on the 24-hour clock, in the computer's time zone. */
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

/** C-HLP-2: how many Claude sessions work or wait on Juan. */
const working = (n: number) => (n === 0 ? 'no Claude sessions working' : n === 1 ? '1 Claude session working' : `${n} Claude sessions working`)

/** The helper's facts, read when the card opens and again on Check again; undefined until it answers, and for good when it does not. */
function useHostInfo(): [HostInfo | undefined, () => Promise<void>] {
  const [info, setInfo] = useState<HostInfo>()
  const refresh = useCallback(() => fetchHost().then(setInfo, () => {}), [])
  useEffect(() => void refresh(), [refresh])
  return [info, refresh]
}

/** The Background helper row (flows/background-helper.md §2, C-HLP-1 to C-HLP-4): since when it runs, what it holds, its pid and log. */
function HelperRow({ info }: { info: HostInfo }) {
  const restart = useHelperRestart()
  const quit = useQuitAndStop()
  // Only the desktop app has a helper that main can restart.
  const canRestart = helperBridge() !== undefined
  async function copy() {
    try {
      await navigator.clipboard.writeText(info.logPath)
      toast({ tone: 'success', text: 'Copied path' })
    } catch {
      toast({ tone: 'warning', text: "Couldn't copy the path. Select it and copy it by hand." })
    }
  }
  return (
    <div className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)] gap-x-4 gap-y-1 max-sm:grid-cols-1">
      <dt className="small font-semibold">Background helper</dt>
      <dd className="m-0 flex min-w-0 flex-col gap-0.5">
        <span className="small inline-flex items-center gap-2">
          <span className={`inline-block size-2 flex-none rounded-full ${DOTS.found}`} aria-hidden="true" />
          <span>
            <b>Running since {clock(info.startedAt)}</b>
            <span className="text-ink-2"> · {working(info.activeSessions)}</span>
          </span>
        </span>
        <span className="cc-mono caption break-all text-muted">{`Process ${info.pid} · Log: ${info.logPath}`}</span>
        <span className="caption text-ink-2">Keeps Claude working after you close Command Center. It stops by itself 10 minutes after the last Claude session finishes.</span>
        <span className="mt-1 flex flex-wrap gap-2">
          {canRestart && (
            <>
              <Button variant="secondary" size="sm" loading={restart.busy && !restart.confirming} onClick={() => void restart.ask()}>Stop background helper</Button>
              <Button variant="secondary" size="sm" loading={quit.busy && !quit.open} onClick={() => void askQuitAndStop()}>Quit and stop Claude</Button>
            </>
          )}
          <Button variant="ghost" size="sm" icon="copy" onClick={() => void copy()}>Copy path</Button>
        </span>
        {restart.confirming && (
          <RestartHelperDialog
            title="Stop the background helper?"
            confirmLabel="Stop helper"
            active={restart.confirming.active}
            waiting={restart.confirming.waiting}
            busy={restart.busy}
            onCancel={restart.cancel}
            onConfirm={() => void restart.restart()}
          />
        )}
      </dd>
    </div>
  )
}

/** The Machine card (R-OS-5, R-OS-6): what was found on this computer, read-only, and Check again. */
export function MachineCard({ report }: { report: MachineReport | undefined }) {
  const [checking, setChecking] = useState(false)
  const [host, refreshHost] = useHostInfo()
  async function check() {
    setChecking(true)
    try {
      await Promise.all([recheckMachine(), refreshHost()])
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
          {host && <HelperRow info={host} />}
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
