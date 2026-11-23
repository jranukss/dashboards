import { useParams } from 'react-router'
import { useLoaded, useOpenCounts, useProject } from '../data/cache.ts'
import { useFolderFacts } from '../data/claudeMd.ts'
import { ProjectSessions } from '../features/projectSessions/ProjectSessions.tsx'
import { Placeholder } from './Placeholder.tsx'
import { ProjectHeader } from './ProjectHeader.tsx'
import { ProjectTabs } from './ProjectTabs.tsx'

/** A project's Claude sessions tab (handoff/v2/screens/session-lists.md): the project's top and tabs as on the Board and Context tabs, then the list. */
export function ProjectSessionsPage() {
  const { id = '' } = useParams()
  const loaded = useLoaded()
  const project = useProject(id)
  const { facts } = useFolderFacts(project?.id)
  const open = useOpenCounts().byProject[id] ?? 0
  if (loaded && !project) return <Placeholder title="Project not found" note="This project is not here any more." />
  const ready = loaded && project !== undefined
  const context = `/projects/${id}/context`
  return (
    <>
      <ProjectHeader project={project} facts={facts} claudeHref={context} changeFolderHref={context} />
      <div className="flex flex-col gap-3">
        <ProjectTabs id={id} active="sessions" count={open} ready={ready} />
        <ProjectSessions key={id} project={project} ready={ready} />
      </div>
    </>
  )
}
