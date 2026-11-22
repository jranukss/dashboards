import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { Project } from '../../../shared/model.ts'
import { useToday } from '../../app/today.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { Dialog } from '../../ds/organisms/Dialog'
import { archiveFacts, archiveLines } from '../archive/archiveFacts.ts'
import { archiveProject } from '../archive/projectArchive.ts'
import { useProjectTasks } from '../archive/useProjectTasks.ts'
import { useRunningSessions } from '../archive/useRunningSessions.ts'

const WAIT_REASON = 'Waiting for the background runs to stop.'

/**
 * The "Archive ‹project›?" dialog (product/screens/dialogs.md, flows/archive-and-unarchive.md): what changes, only the lines
 * that apply, with real counts. Confirm archives, opens Home and offers Undo; Cancel and Escape change nothing.
 */
export function ArchiveDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const navigate = useNavigate()
  const gate = useSaveGate()
  const today = new Date(`${useToday()}T00:00:00`)
  const lines = archiveLines(archiveFacts(useProjectTasks(project.id), today, useRunningSessions(project.id)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function confirm() {
    setBusy(true)
    setError(undefined)
    const reply = await archiveProject(project, navigate)
    setBusy(false)
    if (reply.kind === 'refused') setError(reply.error)
    else if (reply.kind === 'unreachable') setError(CANNOT_SAVE_REASON)
    else onClose()
  }

  return (
    <Dialog
      size="confirm"
      title={`Archive ${project.name}?`}
      description="It leaves the sidebar, Home and Due dates. Nothing is deleted, and you can unarchive it from Archived projects."
      error={error}
      closeReason={busy ? WAIT_REASON : undefined}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" disabledReason={busy ? WAIT_REASON : undefined} onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon="archive" loading={busy} {...gate} onClick={() => void confirm()}>Archive project</Button>
        </>
      }
    >
      {lines.length > 0 && (
        <ul className="small m-0 flex flex-col gap-1 rounded-md bg-surface-2 py-3 pr-3 pl-8 text-ink-2">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
