import { useEffect, useId, useRef, useState } from 'react'
import { checkFolder, openProjectFolder, pickFolder } from '../../data/api.ts'
import type { FolderCheck } from '../../data/api.ts'
import { send } from '../../data/commands.ts'
import { checkMessage } from '../../data/folderReasons.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import type { Project } from '../../../shared/model.ts'
import { Button } from '../../ds/atoms/Button'
import { TextInput } from '../../ds/atoms/TextInput'
import { Field } from '../../ds/molecules/Field'
import { FOLDER_REQUIRED, PICKER_FAILED } from '../dialogs/NewProjectDialog.tsx'
import { toast } from '../toasts/useToast.ts'

const CHECK_FAILED = "Couldn't check that folder. Try again."
const THIS_FOLDER = "That is already this project's folder."

export interface FolderCardProps {
  project: Project
  /** Called after the folder was changed, so the page can ask the new folder about its CLAUDE.md. */
  onChanged: () => void
  /** Archived: only Open folder and Copy path. */
  readOnly?: boolean
  /** Tells the page whether the Change folder form is open, so Archive project waits for it. */
  onEditingChange?: (editing: boolean) => void
}

/**
 * The Folder card of the Context tab (product/screens/project-context.md): the path, Open folder, Copy path and Change
 * folder. Change folder opens a field with Browse inside the card and applies the checks of the New project dialog
 * (R-OS-10, R-PROJ-2); the server's refusals (Q-030: a task is In progress or Waiting) are shown under the field.
 */
export function FolderCard({ project, onChanged, readOnly, onEditingChange }: FolderCardProps) {
  const heading = useId()
  const canSave = useCanSave()
  const reason = canSave ? undefined : CANNOT_SAVE_REASON
  const changeId = `${heading}-change`
  const inputId = `${heading}-input`
  const browseId = `${heading}-browse`
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [message, setMessage] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  // Bumped when the text changes or the form closes, so a check or a save that was waiting for an answer is dropped.
  const asked = useRef(0)
  const focus = (id: string) => document.getElementById(id)?.focus()
  // Set when focus must go to a control that is not on the page yet; the object changes on every request.
  const [moveFocus, setMoveFocus] = useState<{ id: string }>()
  useEffect(() => {
    onEditingChange?.(editing)
    return () => onEditingChange?.(false)
  }, [editing, onEditingChange])
  useEffect(() => {
    if (moveFocus) focus(moveFocus.id)
  }, [moveFocus])

  async function open() {
    const result = await openProjectFolder(project.id)
    if (!result.ok) toast({ tone: 'warning', text: `Couldn't open the folder: ${result.error}` })
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(project.folder)
      toast({ tone: 'success', text: 'Copied path' })
    } catch {
      toast({ tone: 'warning', text: "Couldn't copy the path. Select it and copy it by hand." })
    }
  }

  function begin() {
    setValue(project.folder)
    setMessage(undefined)
    setEditing(true)
    setMoveFocus({ id: inputId })
  }

  function close() {
    asked.current++
    setEditing(false)
    setBusy(false)
    setMoveFocus({ id: changeId })
  }

  function change(text: string) {
    asked.current++
    setValue(text)
    setMessage(undefined)
  }

  async function browse() {
    setPicking(true)
    setMessage(undefined)
    try {
      const picked = await pickFolder()
      if ('path' in picked && typeof picked.path === 'string') change(picked.path)
    } catch {
      setMessage(PICKER_FAILED)
    } finally {
      setPicking(false)
      focus(browseId)
    }
  }

  async function apply() {
    if (!value.trim()) {
      setMessage(FOLDER_REQUIRED)
      focus(inputId)
      return
    }
    const ticket = ++asked.current
    setBusy(true)
    setMessage(undefined)
    let answer: FolderCheck
    try {
      answer = await checkFolder(value)
    } catch {
      if (ticket === asked.current) {
        setBusy(false)
        setMessage(CHECK_FAILED)
      }
      return
    }
    if (ticket !== asked.current) return
    const problem = answer.ok && answer.usedBy?.id === project.id ? THIS_FOLDER : checkMessage(answer)
    if (!answer.ok || problem) {
      setBusy(false)
      setMessage(problem)
      focus(inputId)
      return
    }
    const reply = await send({ type: 'project.changeFolder', payload: { id: project.id, folder: answer.path }, expect: { rev: project.rev } })
    if (ticket !== asked.current) return
    setBusy(false)
    if (reply.kind === 'ok') {
      onChanged()
      close()
      return
    }
    setMessage(reply.kind === 'refused' ? reply.error : reply.kind === 'unreachable' ? CANNOT_SAVE_REASON : 'The project changed in another tab. Check the folder and try again.')
    focus(inputId)
  }

  return (
    <section className="cc-card cc-panel" aria-labelledby={heading}>
      <div className="cc-panel__head">
        <h2 id={heading} className="cc-panel__title heading">Folder</h2>
      </div>
      <p className="mono-sm break-all" data-testid="project-folder">{project.folder}</p>
      <p className="caption text-muted">Claude reads and edits the files in this folder.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button icon="folder" onClick={() => void open()}>Open folder</Button>
        <Button icon="copy" onClick={() => void copy()}>Copy path</Button>
        {!editing && !readOnly && <Button id={changeId} variant="ghost" disabled={!canSave} title={reason} onClick={begin}>Change folder</Button>}
      </div>
      {editing && (
        // Enter in the field applies the change and Escape gives it up, as in a dialog.
        <div
          className="flex flex-col gap-2"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              close()
            } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement && canSave && !busy) void apply()
          }}
        >
          <Field label="New folder" htmlFor={inputId} hint="where the work lives" error={message}>
            <TextInput id={inputId} className="mono" value={value} readOnly={busy} autoComplete="off" spellCheck={false} onChange={(e) => change(e.target.value)} />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button id={browseId} icon="folder" loading={picking} onClick={() => void browse()}>Browse</Button>
            <Button variant="primary" loading={busy} disabled={!canSave} title={reason} onClick={() => void apply()}>Use this folder</Button>
            <Button variant="ghost" onClick={close}>Cancel</Button>
          </div>
        </div>
      )}
    </section>
  )
}
