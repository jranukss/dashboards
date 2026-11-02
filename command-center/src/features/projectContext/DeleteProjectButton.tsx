import { useState } from 'react'
import type { Project } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { UNSAVED_REASON } from '../archive/ArchiveProjectButton.tsx'
import { DeleteProjectDialog } from '../dialogs/DeleteProjectDialog.tsx'

/**
 * The Delete project button with its confirmation. Disabled while the server is unreachable, and while the page holds `unsaved`
 * work (CLAUDE.md edits, an open Change folder form): deleting would lose it, the same guard as Archive project (T05.07).
 */
export function DeleteProjectButton({ project, unsaved }: { project: Project; unsaved?: boolean }) {
  const canSave = useCanSave()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="danger" icon="trash" disabled={!canSave || unsaved} title={!canSave ? CANNOT_SAVE_REASON : unsaved ? UNSAVED_REASON : undefined} onClick={() => setOpen(true)}>Delete project</Button>
      {open && <DeleteProjectDialog project={project} onClose={() => setOpen(false)} />}
    </>
  )
}
