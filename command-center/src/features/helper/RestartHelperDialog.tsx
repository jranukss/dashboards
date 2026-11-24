import { Button } from '../../ds/atoms/Button'
import { Dialog } from '../../ds/organisms/Dialog'
import { stopsLine } from './copy.ts'

export interface RestartHelperDialogProps {
  /** C-HLP-6 for Stop background helper, C-HLP-19 for Restart now. */
  title: string
  /** C-HLP-8 "Stop helper" or C-HLP-19 "Restart helper". */
  confirmLabel: string
  /** Sessions working or waiting, and how many of those wait on an answer. */
  active: number
  waiting: number
  busy: boolean
  onCancel: () => void
  onConfirm: () => void
}

/** The confirm before the background helper is stopped (flows/background-helper.md section 2): says what stops, focus starts on Cancel, nothing happens until the button is pressed. */
export function RestartHelperDialog({ title, confirmLabel, active, waiting, busy, onCancel, onConfirm }: RestartHelperDialogProps) {
  return (
    <Dialog
      size="confirm"
      role="alertdialog"
      title={title}
      description={stopsLine(active, waiting)}
      closeReason={busy ? 'Waiting for the background helper to restart.' : undefined}
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          <Button variant="ghost" disabledReason={busy ? 'Waiting for the background helper to restart.' : undefined} onClick={onCancel}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    />
  )
}
