import { Button } from '../../ds/atoms/Button'
import { Dialog } from '../../ds/organisms/Dialog'
import type { View } from './switchText.ts'

/** Why switching needs Juan's word: a turn is running, or a request is waiting for his answer (which wins when both). */
export interface SwitchAsk {
  to: View
  reason: 'working' | 'waiting'
  /** Queued messages that would turn Paused. */
  queued: number
}

/** C-SW-1 to C-SW-3 and C-SW-6. */
const body = ({ reason, queued }: SwitchAsk) => {
  const first =
    reason === 'waiting'
      ? 'Claude is waiting for your answer. Switching cancels the request; Claude asks again when it continues.'
      : 'Claude is in the middle of a step. Switching stops it now. The conversation is kept, and you can ask Claude to continue.'
  if (queued === 0) return first
  return `${first} ${queued === 1 ? 'Your queued message will be paused; it waits for you in the chat.' : `Your ${queued} queued messages will be paused; they wait for you in the chat.`}`
}

export interface SwitchConfirmProps {
  ask: SwitchAsk
  onCancel: () => void
  onConfirm: () => void
}

/** The confirm before a running turn or a waiting request is stopped for a switch (flows/switch-view.md step 2): focus starts on Cancel, Escape cancels, nothing happens until the button is pressed. */
export function SwitchConfirm({ ask, onCancel, onConfirm }: SwitchConfirmProps) {
  return (
    <Dialog
      size="confirm"
      role="alertdialog"
      title={`Stop Claude and switch to the ${ask.to === 'terminal' ? 'terminal' : 'chat'}?`}
      description={body(ask)}
      onClose={onCancel}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            Stop and switch
          </Button>
        </>
      }
    />
  )
}
