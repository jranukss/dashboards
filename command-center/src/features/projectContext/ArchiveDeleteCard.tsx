import { useId } from 'react'
import { Button } from '../../ds/atoms/Button'

/**
 * The Archive or delete card of the Context tab. The two buttons open the dialogs of T05.07 (Archive project) and
 * T05.08 (Delete project); until those are built they do nothing, like the header's Archive project.
 */
export function ArchiveDeleteCard() {
  const heading = useId()
  return (
    <section className="cc-card cc-panel" aria-labelledby={heading}>
      <div className="cc-panel__head">
        <h2 id={heading} className="cc-panel__title heading">Archive or delete</h2>
      </div>
      <p className="small text-ink-2">Finished with it? Archiving hides it and keeps everything. Delete removes it from Command Center for good; the folder stays on disk.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button icon="archive">Archive project</Button>
        <Button variant="danger" icon="trash">Delete project</Button>
      </div>
    </section>
  )
}
