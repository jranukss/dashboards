import { useNavigate } from 'react-router'
import type { Project } from '../../shared/model.ts'
import type { FolderFacts } from '../data/claudeMd.ts'
import { Button } from '../ds/atoms/Button'
import { Tag } from '../ds/atoms/Tag'
import { Banner } from '../ds/organisms/Banner'
import { PageHeader } from '../ds/organisms/PageHeader'

/**
 * The project page's top, the same on the Board and Context tabs: the folder-missing banner, the title with the folder
 * and the CLAUDE.md tag, and the actions. `claudeHref` is where the tag goes: the Context tab, or the card on it.
 * No CLAUDE.md tag while the folder is missing (BUG-040): the banner says what to do first. The Add task and Archive project buttons do nothing yet (T06.01, T05.07).
 */
export function ProjectHeader({ project, facts, claudeHref, changeFolderHref }: { project: Project | undefined; facts: FolderFacts | undefined; claudeHref: string; changeFolderHref?: string }) {
  const navigate = useNavigate()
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
            <Button variant="primary" icon="plus">Add task</Button>
            <Button icon="archive">Archive project</Button>
          </>
        }
      />
    </>
  )
}
