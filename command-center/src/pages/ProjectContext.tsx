import { useState } from 'react'
import { useParams } from 'react-router'
import { useLoaded, useOpenCounts, useProject } from '../data/cache.ts'
import { useFolderFacts } from '../data/claudeMd.ts'
import { Button } from '../ds/atoms/Button'
import { Dialog } from '../ds/organisms/Dialog'
import { ClaudeMdCard } from '../features/claudeMd/ClaudeMdCard.tsx'
import { useLeaveGuard } from '../features/claudeMd/useLeaveGuard.ts'
import { ArchiveDeleteCard } from '../features/projectContext/ArchiveDeleteCard.tsx'
import { FolderCard } from '../features/projectContext/FolderCard.tsx'
import { ProjectCard } from '../features/projectContext/ProjectCard.tsx'
import { Placeholder } from './Placeholder.tsx'
import { ProjectHeader } from './ProjectHeader.tsx'
import { ProjectTabs } from './ProjectTabs.tsx'

/**
 * A project's Context tab (product/screens/project-context.md): the CLAUDE.md editor and what else Claude reads.
 * The side column (Folder, Project, Archive or delete) is for an active project; the archived view comes with T05.07.
 */
export function ProjectContext() {
  const { id = '' } = useParams()
  const loaded = useLoaded()
  const project = useProject(id)
  const { facts, refresh } = useFolderFacts(project?.id)
  const open = useOpenCounts().byProject[id] ?? 0
  const [dirty, setDirty] = useState(false)
  const guard = useLeaveGuard(dirty, {
    tabStrip: 'nav[aria-label="Project sections"]',
    focusFallback: () => document.querySelector<HTMLElement>('#claude-md textarea'),
  })

  if (loaded && !project) return <Placeholder title="Project not found" note="This project is not here any more." />

  const ready = loaded && project !== undefined
  return (
    <>
      <ProjectHeader project={project} facts={facts} claudeHref="#claude-md" />
      <div className="flex flex-col gap-3">
        <ProjectTabs id={id} active="context" count={open} ready={ready} />
        <div className="flex flex-wrap items-start gap-6">
          <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
            {ready && <ClaudeMdCard key={id} projectId={id} onWritten={refresh} onDirtyChange={setDirty} />}
            <section className="cc-card cc-panel" aria-labelledby="ctx-other">
              <div className="cc-panel__head">
                <h2 id="ctx-other" className="cc-panel__title heading">Other files Claude reads here</h2>
              </div>
              <p className="small text-ink-2">CLAUDE.md is loaded automatically. Claude opens other files when it needs them, and reads the rest of the folder as it works.</p>
            </section>
          </div>
          {ready && project.closedAt === undefined && (
            <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
              <FolderCard key={id} project={project} onChanged={refresh} />
              <ProjectCard key={`${id}-project`} project={project} />
              <ArchiveDeleteCard />
            </div>
          )}
        </div>
      </div>
      <Dialog
        open={guard.blocked}
        role="alertdialog"
        size="confirm"
        title="Discard changes to CLAUDE.md?"
        description="You have changes that are not saved. They are lost if you leave this page."
        onClose={guard.stay}
        footer={
          <>
            <Button variant="ghost" onClick={guard.stay}>Keep editing</Button>
            <Button variant="danger" onClick={guard.leave}>Discard</Button>
          </>
        }
      />
    </>
  )
}
