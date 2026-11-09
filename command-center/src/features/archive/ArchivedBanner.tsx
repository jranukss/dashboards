import { useNavigate } from 'react-router'
import type { Project } from '../../../shared/model.ts'
import { liveRuns } from '../../../shared/runs.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { Banner } from '../../ds/organisms/Banner'
import { archivedOn } from './archivedOn.ts'
import { bannerSentences, desktopRunning, stoppedRuns } from './archiveFacts.ts'
import { unarchiveProject } from './projectArchive.ts'
import { useProjectTasks } from './useProjectTasks.ts'

/**
 * The archived project's banner (product/screens/archived-project.md): the archive date, what archiving did to its
 * sessions (only the sentences that apply) and Unarchive project, which needs no confirmation.
 */
export function ArchivedBanner({ project }: { project: Project }) {
  const navigate = useNavigate()
  const canSave = useCanSave()
  const tasks = useProjectTasks(project.id)
  return (
    <Banner
      title={`Archived ${archivedOn(project.closedAt ?? 0)}.`}
      action={
        <Button variant="primary" icon="undo" disabled={!canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} onClick={() => void unarchiveProject(project, navigate)}>
          Unarchive project
        </Button>
      }
    >
      Hidden from the sidebar, Home and Due dates. Nothing was deleted. {bannerSentences(stoppedRuns(tasks), desktopRunning(tasks), liveRuns(tasks).length).join(' ')}
    </Banner>
  )
}
