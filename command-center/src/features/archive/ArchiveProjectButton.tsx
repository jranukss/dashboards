import { useState } from 'react'
import type { Project } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { ArchiveDialog } from '../dialogs/ArchiveDialog.tsx'

/**
 * The Archive project button with its confirmation. Without a `project` (still loading, BUG-039) it is disabled, so
 * nothing acts on a project that has not loaded; while the server is unreachable it is disabled with the reason.
 */
export function ArchiveProjectButton({ project }: { project: Project | undefined }) {
  const canSave = useCanSave()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button icon="archive" disabled={!project || !canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} onClick={() => setOpen(true)}>Archive project</Button>
      {open && project && <ArchiveDialog project={project} onClose={() => setOpen(false)} />}
    </>
  )
}
