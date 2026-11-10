import { useState } from 'react'
import { recheckMachine } from '../../app/useMachineReport.ts'
import { useFields } from '../../data/cache.ts'
import { changeHooks } from '../../data/api.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { Dialog } from '../../ds/organisms/Dialog'
import { hooksView, sinceText } from '../hooks/hooksText.ts'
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
  const canSave = useCanSave()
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
          <Button variant="primary" loading={busy} disabled={!canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} onClick={() => void confirm()}>Remove hooks</Button>
        </>
      }
    />
  )
}

/**
 * The Claude Code hooks row of Settings → Claude (flows/install-claude-hooks.md): the installer's last result, with Remove
 * hooks or Install hooks. Only linked tasks are ever looked at for "no events", so nothing here says every session is watched.
 */
export function HooksRow() {
  const canSave = useCanSave()
  const view = hooksView(useFields().meta?.hooks)
  const [removing, setRemoving] = useState(false)
  const [installing, setInstalling] = useState(false)
  const reason = canSave ? undefined : CANNOT_SAVE_REASON
  async function install() {
    setInstalling(true)
    await change('install')
    setInstalling(false)
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="small">Claude Code hooks</span>
      <div className="flex flex-wrap items-center gap-3">
        <p className="small m-0" data-testid="hooks-state">
          {view.kind === 'installed' && view.noEventsSince !== undefined ? (
            <>
              <b>Installed</b>, but no events received since {sinceText(view.noEventsSince)}
            </>
          ) : view.kind === 'installed' ? (
            <>
              <b>Installed</b> in <span className="cc-mono break-all">{view.path}</span> · {TAIL}
            </>
          ) : view.kind === 'cant-install' ? (
            <>
              <b>Can&apos;t install</b>: {view.why}
            </>
          ) : view.why ? (
            <>
              <b>Not installed</b>: {view.why}
            </>
          ) : (
            <>
              <b>Not installed</b> · Tasks update every 3 seconds.
            </>
          )}
        </p>
        {view.kind === 'installed' ? (
          <Button variant="secondary" disabled={!canSave} title={reason} onClick={() => setRemoving(true)}>Remove hooks</Button>
        ) : (
          <Button variant="secondary" loading={installing} disabled={!canSave} title={reason} onClick={() => void install()}>Install hooks</Button>
        )}
      </div>
      {view.kind === 'installed' && view.noEventsSince !== undefined && <span className="cc-mono caption break-all text-muted">{view.path}</span>}
      {removing && <RemoveDialog onClose={() => setRemoving(false)} />}
    </div>
  )
}
