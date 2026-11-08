import { useState } from 'react'
import type { Project } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { ArchiveDialog } from '../dialogs/ArchiveDialog.tsx'

/**
 * The Archive project button with its confirmation. Without a `project` (still loading, BUG-039) it is disabled, so
 * nothing acts on a project that has not loaded; while the server is unreachable it is disabled with the reason (focusable, T13.06). It is also disabled while the page holds `unsaved`
 * work (CLAUDE.md edits, an open Change folder form): archiving would turn the page read-only and lose it (CR05.07-01).
 */
export const UNSAVED_REASON = 'Save or discard your changes on this page first.'

export function ArchiveProjectButton({ project, unsaved }: { project: Project | undefined; unsaved?: boolean }) {
  const canSave = useCanSave()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button icon="archive" disabled={!project} disabledReason={!canSave ? CANNOT_SAVE_REASON : unsaved ? UNSAVED_REASON : undefined} onClick={() => setOpen(true)}>Archive project</Button>
      {open && project && <ArchiveDialog project={project} onClose={() => setOpen(false)} />}
    </>
  )
}
