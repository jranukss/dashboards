import { useEffect, useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { createClaudeMd, fetchClaudeMd, overwriteClaudeMd } from '../../data/api.ts'
import { FOLDER_REASON_TEXT } from '../../data/folderReasons.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { Icon } from '../../ds/atoms/Icon'
import { Kbd } from '../../ds/atoms/Kbd'
import { TextArea } from '../../ds/atoms/TextArea'
import { EmptyState } from '../../ds/molecules/EmptyState'
import { Dialog } from '../../ds/organisms/Dialog'
import { toast } from '../toasts/useToast.ts'
import { CLAUDE_MD_TEMPLATE } from './template.ts'

const FOLDER_GONE = "This project's folder isn't on this machine any more."
const NOT_ANSWERED = "Couldn't read CLAUDE.md: Command Center's server didn't answer."

/** What the card is showing. `mtime` is the file's modified time when it was opened; none for a file that does not exist yet. */
type View = { kind: 'reading' } | { kind: 'none' } | { kind: 'error'; message: string } | { kind: 'edit'; base: string; mtime?: number }

export interface ClaudeMdCardProps {
  projectId: string
  /** Called after the file was created or saved, so the page can ask the folder again (the header's CLAUDE.md tag). */
  onWritten: () => void
  /** Whether the editor holds changes that are not on disk, so the page can ask before Juan leaves. */
  onDirtyChange: (dirty: boolean) => void
  /** The project is archived: the file is shown as text and nothing can change it. */
  readOnly?: boolean
}

/**
 * The project's CLAUDE.md: read, edited and saved with its own line endings (R-PROJ-6). The file is read once, when the
 * card opens, and its mtime is sent back with every save: a save over a file that changed since is held back and Juan
 * chooses between the two versions. Creating the file writes nothing until Save. An archived project shows the file as text.
 */
export function ClaudeMdCard({ projectId, onWritten, onDirtyChange, readOnly }: ClaudeMdCardProps) {
  const heading = useId()
  const canSave = useCanSave()
  const editorId = `${heading}-editor`
  const [view, setView] = useState<View>({ kind: 'reading' })
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [writeError, setWriteError] = useState<string>()
  const [conflict, setConflict] = useState<{ text: string; mtime: number }>()
  // Set when a control that Juan was using is about to go (Save turns disabled, the EmptyState's button goes): the editor takes focus once the page has re-rendered.
  const [focusEditor, setFocusEditor] = useState(0)
  // The same for the EmptyState's button after Discard on a file that was never saved.
  const [focusCreate, setFocusCreate] = useState(0)

  useEffect(() => {
    let current = true
    fetchClaudeMd(projectId).then(
      (file) => {
        if (!current) return
        if (file.readError) setView({ kind: 'error', message: file.readError })
        else if (file.exists) {
          setView({ kind: 'edit', base: file.text ?? '', mtime: file.mtime })
          setDraft(file.text ?? '')
        } else setView(file.folderMissing ? { kind: 'error', message: FOLDER_GONE } : { kind: 'none' })
      },
      () => current && setView({ kind: 'error', message: NOT_ANSWERED }),
    )
    return () => {
      current = false
    }
  }, [projectId])

  useEffect(() => {
    if (focusEditor) document.getElementById(editorId)?.focus()
  }, [focusEditor, editorId])

  useEffect(() => {
    if (focusCreate) document.querySelector<HTMLElement>('#claude-md .cc-empty button')?.focus()
  }, [focusCreate])

  const editing = view.kind === 'edit'
  const creating = editing && view.mtime === undefined
  const changed = editing && draft !== view.base
  // The one meaning of "unsaved": the caption, Save, Discard and the page's leave guard all read it.
  const unsaved = changed || creating
  useEffect(() => {
    onDirtyChange(unsaved)
  }, [unsaved, onDirtyChange])
  // The page is leaving or switching project: nothing is unsaved any more.
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])

  function create() {
    setView({ kind: 'edit', base: CLAUDE_MD_TEMPLATE })
    setDraft(CLAUDE_MD_TEMPLATE)
    setWriteError(undefined)
    setFocusEditor((n) => n + 1)
  }

  function discard() {
    if (view.kind !== 'edit') return
    setWriteError(undefined)
    if (creating) {
      setView({ kind: 'none' })
      setFocusCreate((n) => n + 1)
      return
    }
    setDraft(view.base)
    setFocusEditor((n) => n + 1)
  }

  /** Writes the draft: creates the file, or replaces it if its mtime is `expect`. */
  async function write(expect = view.kind === 'edit' ? view.mtime : undefined) {
    if (view.kind !== 'edit' || busy || !canSave) return
    const created = expect === undefined
    setBusy(true)
    setWriteError(undefined)
    const reply = created ? await createClaudeMd(projectId, draft) : await overwriteClaudeMd(projectId, draft, expect)
    setBusy(false)
    if (reply.ok) {
      setView({ kind: 'edit', base: draft, mtime: reply.mtime })
      setConflict(undefined)
      toast({ tone: 'success', text: created ? 'Created CLAUDE.md in the project folder' : 'Saved CLAUDE.md' })
      onWritten()
      setFocusEditor((n) => n + 1)
    } else if (reply.disk) {
      setConflict(reply.disk)
    } else {
      setConflict(undefined)
      setWriteError(reply.reason ? FOLDER_REASON_TEXT[reply.reason] : reply.error)
    }
  }

  function loadDisk() {
    if (!conflict) return
    setView({ kind: 'edit', base: conflict.text, mtime: conflict.mtime })
    setDraft(conflict.text)
    setConflict(undefined)
    setFocusEditor((n) => n + 1)
  }

  // Ctrl+S saves from the editor only; the browser's own Save page dialog never opens over it.
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return
    e.preventDefault()
    if (canSave && unsaved) void write()
  }

  const reason = canSave ? undefined : CANNOT_SAVE_REASON
  return (
    <section id="claude-md" className="cc-card cc-panel" aria-labelledby={heading}>
      <div className="cc-panel__head flex-wrap items-baseline">
        <h2 id={heading} className="cc-panel__title heading" style={{ flex: 'none', fontFamily: 'var(--font-mono)' }}>CLAUDE.md</h2>
        <span className="caption text-muted flex-[1_1_280px]">
          Instructions Claude reads at the start of every conversation in this project: tasks you run from here and sessions you open in a terminal.
        </span>
      </div>
      {view.kind === 'error' && <ErrorLine>{view.message}</ErrorLine>}
      {writeError && <ErrorLine>{writeError}</ErrorLine>}
      {view.kind === 'reading' && <p className="small text-ink-2">Reading CLAUDE.md…</p>}
      {view.kind === 'none' && readOnly && <p className="small text-ink-2">This folder has no CLAUDE.md.</p>}
      {view.kind === 'none' && !readOnly && (
        <EmptyState icon="notes" title="This folder has no CLAUDE.md yet" headingLevel={3} action="Create CLAUDE.md" onAction={create}>
          Add one to tell Claude what the project is, how to work in it, and what to avoid. It starts from a short template.
        </EmptyState>
      )}
      {view.kind === 'edit' && readOnly && (
        <>
          <pre
            tabIndex={0}
            role="region"
            aria-label="CLAUDE.md text"
            className="cc-focus m-0 max-h-[420px] overflow-auto rounded-md bg-surface-2 p-3 whitespace-pre-wrap text-ink-2"
            style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--font-size-small)' }}
          >
            {view.base}
          </pre>
          <p className="caption text-muted">Read-only while the project is archived. Unarchive it to edit.</p>
        </>
      )}
      {view.kind === 'edit' && !readOnly && (
        <>
          <TextArea
            id={editorId}
            aria-label="CLAUDE.md"
            aria-describedby={`${heading}-note`}
            rows={14}
            spellCheck={false}
            readOnly={busy}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--font-size-small)' }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" icon="check" loading={busy} disabled={!canSave || !unsaved} title={reason} onClick={() => void write()}>Save</Button>
            <Button variant="ghost" disabled={busy || !unsaved} onClick={discard}>Discard</Button>
            <span className="caption inline-flex items-center gap-1.5 text-muted"><Kbd>Ctrl S</Kbd> saves</span>
            {unsaved && <span className="caption ml-auto text-ink-2">Unsaved changes</span>}
          </div>
          <p id={`${heading}-note`} className="caption text-muted">Changes apply to the next conversation. Running sessions keep the version they started with.</p>
        </>
      )}
      <Dialog
        open={conflict !== undefined}
        role="alertdialog"
        size="confirm"
        title="CLAUDE.md changed on disk"
        description="The file was changed after you opened it. Overwrite replaces that version with yours. Load the disk version drops your edits and shows the file as it is now."
        onClose={() => setConflict(undefined)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConflict(undefined)}>Cancel</Button>
            <Button onClick={loadDisk}>Load the disk version</Button>
            <Button variant="danger" loading={busy} disabled={!canSave} title={reason} onClick={() => void write(conflict?.mtime)}>Overwrite</Button>
          </>
        }
      />
    </section>
  )
}

function ErrorLine({ children }: { children: string }) {
  return (
    <p className="cc-field__error small" role="alert">
      <Icon name="alert" size={14} />
      {children}
    </p>
  )
}
