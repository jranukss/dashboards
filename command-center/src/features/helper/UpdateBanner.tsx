import { useEffect, useState } from 'react'
import type { HelperUpdate } from '../../../shared/bridge.ts'
import { Button } from '../../ds/atoms/Button'
import { Banner } from '../../ds/organisms/Banner'
import { helperBridge } from './bridge.ts'
import { updateLine } from './copy.ts'
import { RestartHelperDialog } from './RestartHelperDialog.tsx'
import { useHelperRestart } from './useHelperRestart.ts'

/** The update flag main keeps (an old helper was kept because it is busy): read once, then followed. */
function useHelperUpdate(): HelperUpdate | undefined {
  const [update, setUpdate] = useState<HelperUpdate>()
  useEffect(() => {
    const bridge = helperBridge()
    if (!bridge) return
    let current = true
    void bridge.update().then((first) => current && setUpdate(first), () => {})
    const stop = bridge.onUpdate((next) => setUpdate(next))
    return () => {
      current = false
      stop()
    }
  }, [])
  return update
}

/**
 * C-HLP-16 (handoff/v2/screens/background-helper.md, Banners): after an update, an old helper that is still busy is kept and this offers
 * the restart. No Close: it goes when the helper has been replaced, by this button or by main once the old one is idle.
 */
export function UpdateBanner() {
  const update = useHelperUpdate()
  const restart = useHelperRestart()
  if (!update?.pending) return null
  return (
    <>
      <Banner tone="accent" icon="refresh" action={<Button variant="secondary" size="sm" loading={restart.busy && !restart.confirming} onClick={() => void restart.ask()}>Restart now</Button>}>
        {updateLine(update.sessions)}
      </Banner>
      {restart.confirming ? (
        <RestartHelperDialog
          title="Restart the background helper?"
          confirmLabel="Restart helper"
          active={restart.confirming.active}
          waiting={restart.confirming.waiting}
          busy={restart.busy}
          onCancel={restart.cancel}
          onConfirm={() => void restart.restart()}
        />
      ) : null}
    </>
  )
}
