import { useId, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { TITLE_MAX, TITLE_REQUIRED } from '../../../shared/commands.ts'
import type { Priority } from '../../../shared/model.ts'
import { useFields, useProjects } from '../../data/cache.ts'
import { send } from '../../data/commands.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { DateInput } from '../../ds/atoms/DateInput'
import { Select } from '../../ds/atoms/Select'
import { TextArea } from '../../ds/atoms/TextArea'
import { TextInput } from '../../ds/atoms/TextInput'
import { Combobox } from '../../ds/molecules/Combobox'
import { Field } from '../../ds/molecules/Field'
import { Segmented } from '../../ds/molecules/Segmented'
import { Dialog } from '../../ds/organisms/Dialog'
import { toast } from '../toasts/useToast.ts'
import type { AddTaskPreset } from './useAddTaskDialog.ts'

export const NO_PROJECT = 'No project (general)'
export const CONFLICT_TEXT = 'Loaded newer data saved in another tab. Press Add task again.'
/** A project list longer than this is a Combobox, not a Select. */
export const COMBOBOX_OVER = 12
const PRIORITIES: Array<{ value: Priority; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

/**
 * The Add task dialog (product/screens/dialogs.md, flows/add-task.md): the one way to add a task. The task goes to the
 * bottom of Pending. Project starts at the page's project, No project on General tasks, otherwise the last project used
 * (Q-033), but never one that is archived or gone (BUG-023). `onClose` is called after a cancel and after a task was added.
 */
export function AddTaskDialog({ preset, onClose }: { preset: AddTaskPreset; onClose: () => void }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const canSave = useCanSave()
  const { active } = useProjects()
  const lastProjectId = useFields().meta?.lastProjectId
  const base = useId()
  const titleId = `${base}-title`
  const projectFieldId = `${base}-project`

  const wanted = preset.projectId === undefined ? lastProjectId : preset.projectId
  const [projectId, setProjectId] = useState(() => (wanted && active.some((p) => p.id === wanted) ? wanted : ''))
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const [due, setDue] = useState('')
  const [priority, setPriority] = useState<Priority>('none')
  const [titleError, setTitleError] = useState<string>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const options = [{ value: '', label: NO_PROJECT }, ...active.map((p) => ({ value: p.id, label: p.name, color: p.color }))]

  async function add() {
    if (busy) return
    setError(undefined)
    const text = title.trim()
    if (!text) {
      setTitleError(TITLE_REQUIRED)
      document.getElementById(titleId)?.focus()
      return
    }
    setBusy(true)
    const reply = await send({
      type: 'task.create',
      payload: { title: text, ...(details.trim() && { details }), ...(due && { due }), priority, ...(projectId && { projectId }) },
    })
    setBusy(false)
    if (reply.kind === 'refused') return setError(reply.error)
    if (reply.kind === 'unreachable') return setError(CANNOT_SAVE_REASON)
    if (reply.kind === 'conflict') return setError(CONFLICT_TEXT)
    const project = active.find((p) => p.id === projectId)
    const board = project ? `/projects/${project.id}` : '/general'
    if (project && project.id !== lastProjectId) void send({ type: 'meta.setLastProject', payload: { projectId: project.id } })
    toast({
      tone: 'success',
      text: project ? `Task added to ${project.name} · Pending` : 'General task added',
      ...(pathname !== board && { action: { label: 'View', run: () => navigate(board) } }),
    })
    onClose()
  }

  return (
    <Dialog
      open
      size="form"
      title="Add task"
      error={error}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} onClick={() => void add()}>Add task</Button>
        </>
      }
    >
      <Field label="Title" htmlFor={titleId} error={titleError}>
        <TextInput
          id={titleId}
          value={title}
          placeholder="What needs to happen?"
          maxLength={TITLE_MAX}
          readOnly={busy}
          autoComplete="off"
          onChange={(e) => {
            setTitle(e.target.value)
            setTitleError(undefined)
          }}
          onKeyDown={(e) => e.key === 'Enter' && canSave && void add()}
        />
      </Field>
      <Field label="Details" htmlFor={`${base}-details`}>
        <TextArea id={`${base}-details`} rows={3} value={details} readOnly={busy} placeholder="Anything that helps whoever picks this up" onChange={(e) => setDetails(e.target.value)} />
      </Field>
      <Field label="Project" htmlFor={projectFieldId}>
        {options.length > COMBOBOX_OVER ? (
          <Combobox id={projectFieldId} options={options} value={projectId} disabled={busy} onChange={setProjectId} />
        ) : (
          <Select id={projectFieldId} options={options} value={projectId} readOnly={busy} onChange={(e) => setProjectId(e.target.value)} />
        )}
      </Field>
      <Field label="Due" htmlFor={`${base}-due`}>
        <DateInput id={`${base}-due`} value={due} readOnly={busy} onChange={(e) => setDue(e.target.value)} onClear={() => setDue('')} />
      </Field>
      <div className="cc-field">
        <div className="cc-field__label small">
          <label>Priority</label>
        </div>
        <Segmented label="Priority" options={PRIORITIES} value={priority} disabled={busy} onChange={(v) => setPriority(v as Priority)} />
      </div>
    </Dialog>
  )
}
