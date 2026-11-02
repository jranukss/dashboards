import { useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { NotebookClient } from '../../../shared/model.ts'
import { send } from '../../data/commands.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { Select } from '../../ds/atoms/Select'
import { TextArea } from '../../ds/atoms/TextArea'
import { Field } from '../../ds/molecules/Field'
import { toast } from '../toasts/useToast.ts'
import { focusNote } from './focusNote.ts'

export const EMPTY_NOTE = "A note can't be empty."

export interface EditableNote {
  id: string
  text: string
  clientId: string
}

export interface NoteEditorProps {
  note: EditableNote
  /** The clients a note can move to: the active ones, and the note's own client even when it was removed. */
  clients: NotebookClient[]
  /** Closes the editor and says how: the note is still here (`kept`), moved to another client or deleted. */
  onClose: (result: 'kept' | 'moved' | 'deleted') => void
}

/**
 * The inline editor a note turns into (product/screens/weekly-sync-notes.md): its words, its client, Save, Cancel (Escape)
 * and Delete. Saving sends only what changed; a move says where the note went, a delete offers Undo.
 */
export function NoteEditor({ note, clients, onClose }: NoteEditorProps) {
  const canSave = useCanSave()
  const base = useId()
  const [text, setText] = useState(note.text)
  const [clientId, setClientId] = useState(note.clientId)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const reason = canSave ? undefined : CANNOT_SAVE_REASON

  async function save() {
    const trimmed = text.trim()
    if (!trimmed) {
      setError(EMPTY_NOTE)
      return
    }
    const set = { ...(trimmed !== note.text && { text: trimmed }), ...(clientId !== note.clientId && { clientId }) }
    if (!Object.keys(set).length) {
      onClose('kept')
      return
    }
    setBusy(true)
    const reply = await send({ type: 'notebook.patchEntry', payload: { id: note.id, set }, expect: { text: note.text, clientId: note.clientId } })
    setBusy(false)
    if (reply.kind === 'refused') setError(reply.error)
    else if (reply.kind === 'unreachable') setError(CANNOT_SAVE_REASON)
    else {
      // A conflict has already put the newer note on the page, and the toast system says so.
      if (reply.kind === 'ok' && set.clientId) toast({ tone: 'success', text: `Moved to ${clients.find((c) => c.id === set.clientId)?.name ?? 'the other client'}` })
      onClose(reply.kind === 'ok' && set.clientId !== undefined ? 'moved' : 'kept')
    }
  }

  async function remove() {
    setBusy(true)
    const reply = await send({ type: 'notebook.deleteEntry', payload: { id: note.id } })
    setBusy(false)
    if (reply.kind === 'refused') setError(reply.error)
    else if (reply.kind === 'unreachable') setError(CANNOT_SAVE_REASON)
    else {
      const pendingId = reply.kind === 'ok' ? reply.result.pendingDeleteId : undefined
      if (pendingId) toast({ tone: 'info', text: 'Note deleted', action: { label: 'Undo', run: async () => {
        const undone = await send({ type: 'notebook.undoDeleteEntry', payload: { id: pendingId } })
        if (undone.kind === 'ok') focusNote(note.id)
        return undone
      } } })
      onClose('deleted')
    }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    e.preventDefault()
    e.stopPropagation()
    onClose('kept')
  }

  return (
    <div className="flex flex-col gap-2" role="group" aria-label="Edit note" onKeyDown={onKeyDown}>
      <Field label="Note" htmlFor={`${base}-text`} error={error}>
        <TextArea
          id={`${base}-text`}
          rows={3}
          value={text}
          autoFocus
          readOnly={busy}
          onChange={(e) => {
            setText(e.target.value)
            setError(undefined)
          }}
        />
      </Field>
      <Field label="Client" htmlFor={`${base}-client`}>
        <Select id={`${base}-client`} value={clientId} disabled={busy} options={clients.map((c) => ({ value: c.id, label: c.name }))} onChange={(e) => setClientId(e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" loading={busy} disabled={!canSave} title={reason} onClick={() => void save()}>Save</Button>
        <Button variant="ghost" size="sm" onClick={() => onClose('kept')}>Cancel</Button>
        <Button variant="danger" size="sm" icon="trash" className="ml-auto" disabled={!canSave || busy} title={reason} onClick={() => void remove()}>Delete</Button>
      </div>
    </div>
  )
}
