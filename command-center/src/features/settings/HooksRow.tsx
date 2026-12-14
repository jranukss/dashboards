import { useState } from 'react'
import { recheckMachine } from '../../app/useMachineReport.ts'
import { useFields } from '../../data/cache.ts'
import { changeHooks } from '../../data/api.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { Dialog } from '../../ds/organisms/Dialog'
import { hooksView, sinceText } from '../hooks/hooksText.ts'
import type { HooksView } from '../hooks/hooksText.ts'
import { toast } from '../toasts/useToast.ts'

const TAIL = 'tasks update the moment Claude starts, stops or asks.'
const WAIT_REASON = 'Waiting for the hooks to be removed.'
const UNREACHABLE = "Command Center's server isn't reachable"

/** What the installer answered, as a toast: the words Juan reads after Install hooks or Remove hooks. */
async function change(action: 'install' | 'remove'): Promise<boolean> {
  let failure: string | undefined
  try {
    const record = await changeHooks(action)
    if (record.state === 'failed') failure = record.reason ?? 'unknown reason'
  } catch {
    failure = UNREACHABLE
  }
  recheckMachine().catch(() => {})
  if (failure) toast({ tone: 'warning', text: `Couldn't ${action} the hooks: ${failure}` })
  else toast({ tone: 'success', text: action === 'install' ? "Installed Command Center's hooks" : "Removed Command Center's hooks" })
  return failure === undefined
}

function RemoveDialog({ onClose }: { onClose: () => void }) {
  const gate = useSaveGate()
  const [busy, setBusy] = useState(false)
  async function confirm() {
    setBusy(true)
    await change('remove')
    onClose()
  }
  return (
    <Dialog
      size="confirm"
      title="Remove Command Center's hooks?"
      description="Your own hooks stay. Tasks then update every 3 seconds."
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" disabledReason={busy ? WAIT_REASON : undefined} onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} {...gate} onClick={() => void confirm()}>Remove hooks</Button>
        </>
      }
    />
  )
}

/** What one home's hooks say, in the words Juan reads. */
function State({ view }: { view: HooksView }) {
  if (view.kind === 'installed' && view.noEventsSince !== undefined)
    return (
      <>
        <b>Installed</b>, but no events received since {sinceText(view.noEventsSince)}
      </>
    )
  if (view.kind === 'installed')
    return (
      <>
        <b>Installed</b> in <span className="cc-mono break-all">{view.path}</span> · {TAIL}
      </>
    )
  if (view.kind === 'cant-install')
    return (
      <>
        <b>Can&apos;t install</b>: {view.why}
      </>
    )
  if (view.why)
    return (
      <>
        <b>Not installed</b>: {view.why}
      </>
    )
  return (
    <>
      <b>Not installed</b> · Tasks update every 3 seconds.
    </>
  )
}

/** One line per Claude home when there are accounts, each named for its account (T21.04); one line, as before, with System default alone. */
function useHomes(): { label: string; view: HooksView }[] {
  const fields = useFields()
  const accounts = fields.settings?.claudeAccounts ?? []
  const homes = [{ label: 'System default', view: hooksView(fields.meta?.hooks) }]
  for (const account of accounts) homes.push({ label: account.label, view: hooksView(fields.meta?.accountHooks?.[account.id]) })
  return homes
}

/**
 * The Claude Code hooks row of Settings → Claude (flows/install-claude-hooks.md): the installer's last result, with Remove
 * hooks or Install hooks. Only linked tasks are ever looked at for "no events", so nothing here says every session is watched.
 * With accounts there is a line for each Claude home, and both buttons act on every home: Remove hooks while one has them,
 * Install hooks while one has not.
 */
export function HooksRow() {
  const homes = useHomes()
  const several = homes.length > 1
  const installed = homes.some((h) => h.view.kind === 'installed')
  const missing = homes.some((h) => h.view.kind !== 'installed')
  const [removing, setRemoving] = useState(false)
  const [installing, setInstalling] = useState(false)
  const gate = useSaveGate()
  async function install() {
    setInstalling(true)
    await change('install')
    setInstalling(false)
  }
  const single = homes[0]!.view
  return (
    <div className="flex flex-col gap-1.5">
      <span className="small">Claude Code hooks</span>
      <div className="flex flex-wrap items-center gap-3">
        {several ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {homes.map(({ label, view }) => (
              <li key={label} className="small" data-testid="hooks-state">
                <span className="font-semibold">{label}</span> · <State view={view} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="small m-0" data-testid="hooks-state">
            <State view={single} />
          </p>
        )}
        {installed && (
          <Button variant="secondary" {...gate} onClick={() => setRemoving(true)}>Remove hooks</Button>
        )}
        {missing && (
          <Button variant="secondary" loading={installing} {...gate} onClick={() => void install()}>Install hooks</Button>
        )}
      </div>
      {!several && single.kind === 'installed' && single.noEventsSince !== undefined && <span className="cc-mono caption break-all text-muted">{single.path}</span>}
      {removing && <RemoveDialog onClose={() => setRemoving(false)} />}
    </div>
  )
}
