import { useId } from 'react'
import type { Project } from '../../../shared/model.ts'
import { ArchiveProjectButton } from '../archive/ArchiveProjectButton.tsx'
import { DeleteProjectButton } from './DeleteProjectButton.tsx'

/**
 * The Archive or delete card of the Context tab. Archive project opens the same confirmation as the header's button; Delete project
 * opens its own alertdialog. Both wait while the page holds unsaved work.
 */
export function ArchiveDeleteCard({ project, unsaved }: { project: Project; unsaved?: boolean }) {
  const heading = useId()
  return (
    <section className="cc-card cc-panel" aria-labelledby={heading}>
      <div className="cc-panel__head">
        <h2 id={heading} className="cc-panel__title heading">Archive or delete</h2>
      </div>
      <p className="small text-ink-2">Finished with it? Archiving hides it and keeps everything. Delete removes it from Command Center for good; the folder stays on disk.</p>
      <div className="flex flex-wrap items-center gap-2">
        <ArchiveProjectButton project={project} unsaved={unsaved} />
        <DeleteProjectButton project={project} unsaved={unsaved} />
      </div>
    </section>
  )
}
