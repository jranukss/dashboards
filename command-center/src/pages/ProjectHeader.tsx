import { useNavigate } from 'react-router'
import type { Project } from '../../shared/model.ts'
import type { FolderFacts } from '../data/claudeMd.ts'
import { Button } from '../ds/atoms/Button'
import { Tag } from '../ds/atoms/Tag'
import { Banner } from '../ds/organisms/Banner'
import { ArchivedBanner } from '../features/archive/ArchivedBanner.tsx'
import { ArchiveProjectButton } from '../features/archive/ArchiveProjectButton.tsx'
import { useAddTaskDialog } from '../features/dialogs/useAddTaskDialog.ts'
import { PageHeader } from '../ds/organisms/PageHeader'

/**
 * The project page's top, the same on the Board and Context tabs: the folder-missing banner, the title with the folder
 * and the CLAUDE.md tag, and the actions. `claudeHref` is where the tag goes: the Context tab, or the card on it.
 * No CLAUDE.md tag while the folder is missing (BUG-040): the banner says what to do first. Add task opens the Add task dialog on this project and is
 * not shown, and Archive project is disabled, until the project has loaded (BUG-039). An archived project gets its own top
 * (handoff/screens/archived-project.md): the faded title with no actions, and the banner with Unarchive project.
 */
export function ProjectHeader({ project, facts, claudeHref, changeFolderHref, unsaved }: { project: Project | undefined; facts: FolderFacts | undefined; claudeHref: string; changeFolderHref?: string; unsaved?: boolean }) {
  const navigate = useNavigate()
  const { openAddTask } = useAddTaskDialog()
  if (project?.closedAt !== undefined) {
    return (
      <>
        <PageHeader
          crumbs={[{ label: 'Home', href: '/' }, { label: 'Archived projects' }]}
          title={project.name}
          color={project.color}
          faded
          meta={<span className="mono-sm cc-head__path" title={project.folder}>{project.folder}</span>}
        />
        <ArchivedBanner project={project} />
      </>
    )
  }
  return (
    <>
      {facts?.folderMissing && (
        <Banner tone="warning" action={changeFolderHref ? <Button size="sm" onClick={() => navigate(changeFolderHref)}>Change folder</Button> : undefined}>
          This project's folder isn't on this machine any more: {project?.folder}.
        </Banner>
      )}
      <PageHeader
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Projects' }]}
        title={project?.name ?? 'Project'}
        color={project?.color}
        meta={
          project && (
            <>
              <span className="mono-sm cc-head__path" title={project.folder}>{project.folder}</span>
              {facts && !facts.folderMissing && (
                <a href={claudeHref} className="cc-focus" aria-label={facts.exists ? 'CLAUDE.md, open in Context' : 'Create CLAUDE.md'}>
                  <Tag tone="outline" mono icon={facts.exists ? undefined : 'plus'}>CLAUDE.md</Tag>
                </a>
              )}
            </>
          )
        }
        actions={
          <>
            {project && <Button variant="primary" icon="plus" onClick={() => openAddTask({ projectId: project.id })}>Add task</Button>}
            <ArchiveProjectButton project={project} unsaved={unsaved} />
          </>
        }
      />
    </>
  )
}
