import { Button } from '../../ds/atoms/Button'
import { Dialog } from '../../ds/organisms/Dialog'
import { QUIT_STOP_FAILED, quitStopsLine } from '../helper/copy.ts'

export interface QuitAndStopDialogProps {
  /** Sessions working or waiting, and how many of those wait on an answer: live, so the body follows them while the dialog is open. */
  active: number
  waiting: number
  busy: boolean
  /** A Claude process would not stop (C-HLP-29). */
  failed: boolean
  onCancel: () => void
  onConfirm: () => void
}

const BUSY = 'Waiting for Claude to stop.'

/** The confirm of Quit and stop Claude (C-HLP-18, flows/background-helper.md section 4a): focus starts on Cancel, Escape cancels, and it never closes by itself. */
export function QuitAndStopDialog({ active, waiting, busy, failed, onCancel, onConfirm }: QuitAndStopDialogProps) {
  return (
    <Dialog
      size="confirm"
      role="alertdialog"
      title="Quit and stop Claude?"
      description={quitStopsLine(active, waiting)}
      error={failed ? QUIT_STOP_FAILED : undefined}
      closeReason={busy ? BUSY : undefined}
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          <Button variant="ghost" disabledReason={busy ? BUSY : undefined} onClick={onCancel}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={onConfirm}>Stop and quit</Button>
        </>
      }
    />
  )
}
