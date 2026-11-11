import { useId, useRef, useState } from 'react'
import { CLIENT_NAME_MAX, sameName } from '../../../shared/notebook.ts'
import type { Notebook, NotebookClient } from '../../../shared/model.ts'
import { send } from '../../data/commands.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { IconButton } from '../../ds/atoms/IconButton'
import { TextInput } from '../../ds/atoms/TextInput'
import { Field } from '../../ds/molecules/Field'
import { Dialog } from '../../ds/organisms/Dialog'
import { toast } from '../toasts/useToast.ts'

const duplicateName = (name: string) => `${name} is already in the list.`

/** One client's name, renamed in place: Enter or leaving the field saves it, Escape puts the old name back. */
function ClientRow({ client, active, addId }: { client: NotebookClient; active: NotebookClient[]; addId: string }) {
  const canSave = useCanSave()
  const gate = useSaveGate()
  const id = useId()
  const [draft, setDraft] = useState(client.name)
  const [error, setError] = useState<string>()
  const row = useRef<HTMLLIElement>(null)

  async function commit() {
    const name = draft.trim()
    if (name === client.name) {
      setDraft(client.name)
      return
    }
    if (!name) {
      setError('Give the client a name.')
      return
    }
    if (active.some((c) => c.id !== client.id && sameName(c.name, name))) {
      setError(duplicateName(name))
      return
    }
    const reply = await send({ type: 'notebook.clients.rename', payload: { id: client.id, name }, expect: { name: client.name } })
    if (reply.kind === 'ok') setError(undefined)
    else if (reply.kind === 'refused') setError(reply.error)
    else {
      setError(reply.kind === 'unreachable' ? CANNOT_SAVE_REASON : undefined)
      setDraft(client.name)
    }
  }

  async function remove() {
    // The row goes away, so focus moves to the next row's name, the one before it, or the Add field, never to the page.
    const next = row.current?.nextElementSibling ?? row.current?.previousElementSibling
    const reply = await send({ type: 'notebook.clients.remove', payload: { id: client.id } })
    if (reply.kind === 'refused') setError(reply.error)
    else if (reply.kind === 'ok') {
      const target = next?.querySelector<HTMLElement>('input') ?? document.getElementById(addId)
      target?.focus()
      toast({
        tone: 'info',
        text: `Removed ${client.name}. Past notes keep it.`,
        action: {
          label: 'Undo',
          run: async () => {
            const undone = await send({ type: 'notebook.clients.undoRemove', payload: { id: client.id } })
            if (undone.kind === 'ok') requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-client="${client.id}"]`)?.focus())
            return undone
          },
        },
      })
    }
  }

  return (
    <li ref={row} className="flex items-start gap-2">
      <Field label="Client name" htmlFor={id} error={error} className="min-w-0 flex-1">
        <TextInput
          id={id}
          data-client={client.id}
          value={draft}
          maxLength={CLIENT_NAME_MAX}
          readOnly={!canSave}
          title={canSave ? undefined : CANNOT_SAVE_REASON}
          autoComplete="off"
          onChange={(e) => {
            setDraft(e.target.value)
            setError(undefined)
          }}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void commit()
            else if (e.key === 'Escape' && draft !== client.name) {
              // Puts the old name back; a second Escape closes the dialog.
              e.preventDefault()
              e.stopPropagation()
              setDraft(client.name)
              setError(undefined)
            }
          }}
        />
      </Field>
      <div className="pt-[calc(1lh+var(--space-1-5))]">
        <IconButton icon="trash" variant="ghost" label={`Remove ${client.name}`} {...gate} onClick={() => void remove()} />
      </div>
    </li>
  )
}

/**
 * The Clients dialog (handoff/screens/dialogs-and-toasts.md): rename and remove clients and add new ones at the end of the list.
 * Every change is saved as it is made; Done closes. Removing keeps past notes under the name and offers Undo.
 */
export function ClientsDialog({ notebook, onClose }: { notebook: Notebook | undefined; onClose: () => void }) {
  const canSave = useCanSave()
  const gate = useSaveGate()
  const base = useId()
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const active = (notebook?.clients ?? []).filter((c) => c.removedAt === undefined)

  async function add() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Give the client a name.')
      return
    }
    if (active.some((c) => sameName(c.name, trimmed))) {
      setError(duplicateName(trimmed))
      return
    }
    setBusy(true)
    const reply = await send({ type: 'notebook.clients.add', payload: { name: trimmed } })
    setBusy(false)
    if (reply.kind === 'ok') {
      setName('')
      setError(undefined)
    } else setError(reply.kind === 'refused' ? reply.error : reply.kind === 'unreachable' ? CANNOT_SAVE_REASON : undefined)
  }

  return (
    <Dialog
      open
      size="form"
      title="Clients"
      description="The clients you report on. Removing one keeps its past notes."
      error={canSave ? undefined : CANNOT_SAVE_REASON}
      onClose={onClose}
      footer={<Button variant="primary" onClick={onClose}>Done</Button>}
    >
      <div className="flex flex-col gap-4">
        {active.length === 0 ? (
          <p className="small text-ink-2">No clients yet.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {active.map((c) => (
              <ClientRow key={c.id} client={c} active={active} addId={`${base}-add`} />
            ))}
          </ul>
        )}
        <div className="flex items-start gap-2">
          <Field label="Add a client" htmlFor={`${base}-add`} error={error} className="min-w-0 flex-1">
            <TextInput
              id={`${base}-add`}
              value={name}
              maxLength={CLIENT_NAME_MAX}
              autoComplete="off"
              readOnly={busy}
              onChange={(e) => {
                setName(e.target.value)
                setError(undefined)
              }}
              onKeyDown={(e) => e.key === 'Enter' && canSave && !busy && void add()}
            />
          </Field>
          <div className="pt-[calc(1lh+var(--space-1-5))]">
            <Button loading={busy} {...gate} onClick={() => void add()}>Add</Button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
