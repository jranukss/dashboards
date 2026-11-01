import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { PROJECT_NAME_MAX, leastUsedColor } from '../../../shared/projects.ts'
import type { ProjectColor } from '../../../shared/model.ts'
import { checkFolder, createClaudeMd, folderSuggestions, pickFolder } from '../../data/api.ts'
import type { FolderCheck, FolderSuggestion } from '../../data/api.ts'
import { useProjects } from '../../data/cache.ts'
import { send } from '../../data/commands.ts'
import { FOLDER_REASON_TEXT } from '../../data/folderReasons.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { TextArea } from '../../ds/atoms/TextArea'
import { TextInput } from '../../ds/atoms/TextInput'
import { Field } from '../../ds/molecules/Field'
import { SwatchGroup } from '../../ds/molecules/SwatchGroup'
import { Dialog } from '../../ds/organisms/Dialog'
import { toast } from '../toasts/useToast.ts'

export const FOLDER_REQUIRED = 'Choose a folder for the project.'
export const PICKER_FAILED = "Couldn't open the folder picker. Type or paste the folder path instead."
const CHECK_FAILED = "Couldn't check that folder. Try again."
const SUGGESTIONS_SHOWN = 5

/** The last segment of a folder path: what the project is called unless Juan names it. */
function folderName(folder: string): string {
  return (folder.split(/[\\/]+/).filter(Boolean).at(-1) ?? '').slice(0, PROJECT_NAME_MAX)
}

/** The sentence under Folder for a finished check, or nothing when the folder can be a project. */
function checkMessage(result: FolderCheck | undefined): string | undefined {
  if (!result) return undefined
  if (!result.ok) return FOLDER_REASON_TEXT[result.reason]
  if (result.usedBy) return result.usedBy.archived ? `${result.usedBy.name} is archived. Unarchive it instead?` : `${result.usedBy.name} already uses this folder.`
  if (result.notProject) return `Pick a project folder, not ${result.notProject === 'home' ? 'your home folder' : 'a temporary folder'}.`
}

/**
 * The New project dialog (product/screens/dialogs.md, flows/add-project.md): a folder (typed, browsed or picked from
 * the folders Claude has worked in) that is checked before anything is saved, a name, a colour and optional instructions
 * that are saved as the folder's CLAUDE.md. `onClose` is called after a cancel and after a project was made.
 */
export function NewProjectDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const canSave = useCanSave()
  const { active, archived } = useProjects()
  const base = useId()
  const folderId = `${base}-folder`
  const browseId = `${base}-browse`
  const focus = (id: string) => document.getElementById(id)?.focus()
  // Bumped whenever the folder text changes, so an answer to an older text is dropped.
  const asked = useRef(0)

  const [folder, setFolder] = useState('')
  const [checked, setChecked] = useState<{ input: string; result: FolderCheck }>()
  const [name, setName] = useState('')
  const [nameTyped, setNameTyped] = useState(false)
  const [chosenColor, setChosenColor] = useState<ProjectColor>()
  const [instructions, setInstructions] = useState('')
  const [suggestions, setSuggestions] = useState<FolderSuggestion[]>([])
  const [picking, setPicking] = useState(false)
  const [pickFailed, setPickFailed] = useState(false)
  const [folderError, setFolderError] = useState<string>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    folderSuggestions().then((list) => current && setSuggestions(list), () => {})
    return () => {
      current = false
    }
  }, [])

  const result = checked?.input === folder ? checked.result : undefined
  const claudeMd = result?.ok ? result.claudeMd : undefined
  const shownName = nameTyped ? name : folderName(result?.ok ? result.path : folder)
  const color = chosenColor ?? leastUsedColor(active)
  const message = pickFailed ? PICKER_FAILED : (folderError ?? checkMessage(result))
  const used = result?.ok ? result.usedBy : undefined

  /** Asks the server about `input`; undefined when it can't answer or Juan has typed something else meanwhile. */
  async function check(input: string): Promise<FolderCheck | undefined> {
    const ticket = ++asked.current
    if (!input.trim()) {
      setChecked(undefined)
      return undefined
    }
    try {
      const answer = await checkFolder(input)
      if (ticket !== asked.current) return undefined
      setChecked({ input, result: answer })
      return answer
    } catch {
      return undefined
    }
  }

  const onFolderChange = (e: ChangeEvent<HTMLInputElement>) => {
    asked.current++
    setFolder(e.target.value)
    setChecked(undefined)
    setPickFailed(false)
    setFolderError(undefined)
  }

  /** A folder chosen for Juan (Browse or a suggestion): it replaces the text, is checked, and shows its canonical form. */
  async function take(path: string) {
    asked.current++
    setFolder(path)
    setChecked(undefined)
    setFolderError(undefined)
    const answer = await check(path)
    if (answer?.ok && answer.path !== path) {
      setFolder(answer.path)
      setChecked({ input: answer.path, result: answer })
    }
  }

  async function browse() {
    setPicking(true)
    setPickFailed(false)
    try {
      const picked = await pickFolder()
      if ('path' in picked && typeof picked.path === 'string') await take(picked.path)
    } catch {
      setPickFailed(true)
    } finally {
      setPicking(false)
      focus(browseId)
    }
  }

  async function unarchive() {
    const id = used?.id
    const project = archived.find((p) => p.id === id)
    if (!id || !project) return
    setBusy(true)
    const reply = await send({ type: 'project.unarchive', payload: { id }, expect: { rev: project.rev } })
    setBusy(false)
    if (reply.kind === 'ok') {
      toast({ tone: 'success', text: `Unarchived ${project.name}` })
      onClose()
      navigate(`/projects/${id}`)
    } else if (reply.kind === 'refused') setFolderError(reply.error)
    else if (reply.kind === 'unreachable') setFolderError(CANNOT_SAVE_REASON)
    else void check(folder)
  }

  async function create() {
    setFolderError(undefined)
    if (!folder.trim()) {
      setFolderError(FOLDER_REQUIRED)
      focus(folderId)
      return
    }
    setBusy(true)
    const answer = result ?? (await check(folder))
    if (!answer || !answer.ok || answer.usedBy || answer.notProject) {
      if (!answer) setFolderError(CHECK_FAILED)
      setBusy(false)
      focus(folderId)
      return
    }
    const projectName = shownName.trim()
    const reply = await send({ type: 'project.create', payload: { folder: answer.path, ...(projectName && { name: projectName }), color } })
    if (reply.kind !== 'ok') {
      setBusy(false)
      setFolderError(reply.kind === 'refused' ? reply.error : reply.kind === 'unreachable' ? CANNOT_SAVE_REASON : 'The project could not be created. Try again.')
      return
    }
    const created = reply.result.projects.find((p) => p.folder === answer.path) ?? reply.result.projects[0]
    if (!created) {
      setBusy(false)
      setFolderError('The project could not be created. Try again.')
      return
    }
    const written = instructions.trim() ? await createClaudeMd(created.id, instructions) : undefined
    if (written && !written.ok) toast({ tone: 'warning', text: `Created ${created.name}, but couldn't write CLAUDE.md: ${written.reason ? FOLDER_REASON_TEXT[written.reason] : written.error}` })
    else toast({ tone: 'success', text: `Created ${created.name}` })
    onClose()
    navigate(`/projects/${created.id}`)
  }

  return (
    <Dialog
      open
      size="form"
      title="New project"
      description="A project is a folder. Claude runs there and reads its CLAUDE.md."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} onClick={() => void create()}>Create project</Button>
        </>
      }
    >
      {/* Enter in a single-line field creates the project (Dialog.md); the footer's button is outside this wrapper. */}
      <div className="contents" onKeyDown={(e) => e.key === 'Enter' && e.target instanceof HTMLInputElement && canSave && !busy && void create()}>
        <div className="flex flex-col gap-2">
          {/* At 360 px the sheet's padding leaves the input 278 px; a 4 px bleed each side brings it to 286 (AC 2) without touching the shared Dialog. */}
          <div className="-mx-1 flex flex-col gap-2 md:mx-0 md:flex-row md:items-start">
            <Field label="Folder" htmlFor={folderId} hint="where the work lives" error={message} className="min-w-0 flex-1">
              <TextInput id={folderId} className="mono" value={folder} readOnly={busy} autoComplete="off" spellCheck={false} onChange={onFolderChange} onBlur={() => folder.trim() && !result && void check(folder)} />
            </Field>
            {/* From 768 px up: level with the input, below the label (the Field's error can make the row taller). Below it Browse sits under the input. */}
            <div className="small md:pt-[calc(1lh+var(--space-1-5))]">
              <Button id={browseId} icon="folder" loading={picking} onClick={() => void browse()}>Browse</Button>
            </div>
          </div>
          {used && (
            <div className="small">
              {used.archived ? (
                <Button size="sm" disabled={!canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} loading={busy} onClick={() => void unarchive()}>Unarchive</Button>
              ) : (
                <Link to={`/projects/${used.id}`} className="cc-link cc-focus" onClick={onClose}>Open {used.name}</Link>
              )}
            </div>
          )}
          {suggestions.length > 0 && (
            <>
              <span id={`${base}-worked`} className="caption text-muted">Folders Claude has worked in</span>
              <ul aria-labelledby={`${base}-worked`} className="m-0 flex list-none flex-col gap-0.5 p-0">
                {suggestions.slice(0, SUGGESTIONS_SHOWN).map((s) => (
                  <li key={s.folder}>
                    <button type="button" className="cc-nav cc-focus" title={s.folder} onClick={() => void take(s.folder)}>
                      {/* .cc-nav sets the sans family after .mono-sm, so the path carries the mono class itself. */}
                      <span className="mono-sm min-w-0 break-all">{s.folder}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <Field label="Name" htmlFor={`${base}-name`}>
          <TextInput
            id={`${base}-name`}
            value={shownName}
            placeholder="Taken from the folder name"
            maxLength={PROJECT_NAME_MAX}
            readOnly={busy}
            onChange={(e) => {
              setName(e.target.value)
              setNameTyped(true)
            }}
            // A name left empty follows the folder again; while Juan is still typing, empty is just empty.
            onBlur={() => setNameTyped(name !== '')}
          />
        </Field>
        <SwatchGroup value={color} onChange={setChosenColor} disabled={busy} />
        {claudeMd === true ? (
          <p className="small text-ink-2">This folder already has a CLAUDE.md. Edit it from the Context tab.</p>
        ) : (
          <Field label="Instructions for Claude" htmlFor={`${base}-instructions`} hint="optional, saved as CLAUDE.md">
            <TextArea id={`${base}-instructions`} rows={3} value={instructions} readOnly={busy} placeholder="What this project is, how to work in it, what to avoid" onChange={(e) => setInstructions(e.target.value)} />
          </Field>
        )}
      </div>
    </Dialog>
  )
}
