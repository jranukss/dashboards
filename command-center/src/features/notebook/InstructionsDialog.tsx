import { useId, useState } from 'react'
import { DEFAULT_SYNC_INSTRUCTIONS, INSTRUCTIONS_MAX } from '../../../shared/notebook.ts'
import type { Notebook } from '../../../shared/model.ts'
import { send } from '../../data/commands.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { TextArea } from '../../ds/atoms/TextArea'
import { Field } from '../../ds/molecules/Field'
import { Dialog } from '../../ds/organisms/Dialog'
import { toast } from '../toasts/useToast.ts'

export const INSTRUCTIONS_SAVED = 'Instructions saved. They apply from your next message.'

/**
 * The Assistant instructions dialog: the hidden system prompt in a mono TextArea, capped at `INSTRUCTIONS_MAX` characters.
 * Reset to default puts the default text in the box; Save keeps it, and saving the default text (or nothing) stores "use the default".
 */
export function InstructionsDialog({ notebook, onClose }: { notebook: Notebook | undefined; onClose: () => void }) {
  const canSave = useCanSave()
  const id = useId()
  const saved = notebook?.instructions ?? ''
  const [text, setText] = useState(saved.trim() ? saved : DEFAULT_SYNC_INSTRUCTIONS)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function save() {
    const useDefault = !text.trim() || text.trim() === DEFAULT_SYNC_INSTRUCTIONS.trim()
    if (useDefault ? !saved : text === saved) {
      onClose()
      return
    }
    setBusy(true)
    const reply = await send({ type: 'notebook.instructions', payload: useDefault ? { reset: true } : { text }, expect: { instructions: saved } })
    setBusy(false)
    if (reply.kind === 'refused') setError(reply.error)
    else if (reply.kind === 'unreachable') setError(CANNOT_SAVE_REASON)
    else {
      if (reply.kind === 'ok') toast({ tone: 'success', text: INSTRUCTIONS_SAVED })
      onClose()
    }
  }

  return (
    <Dialog
      open
      size="form"
      title="Assistant instructions"
      description="What the Assistant is told before each message. Markdown works."
      error={error}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" className="mr-auto" disabled={busy} onClick={() => setText(DEFAULT_SYNC_INSTRUCTIONS)}>Reset to default</Button>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} onClick={() => void save()}>Save</Button>
        </>
      }
    >
      <Field label="Instructions" htmlFor={id} hint={`${text.length.toLocaleString('en-US')} of ${INSTRUCTIONS_MAX.toLocaleString('en-US')} characters`}>
        <TextArea
          id={id}
          style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--font-size-small)' }}
          rows={14}
          value={text}
          maxLength={INSTRUCTIONS_MAX}
          readOnly={busy}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value)
            setError(undefined)
          }}
        />
      </Field>
    </Dialog>
  )
}
