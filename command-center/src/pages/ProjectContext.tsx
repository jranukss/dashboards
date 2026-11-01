import { useCallback, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useLoaded, useOpenCounts, useProject } from '../data/cache.ts'
import { useFolderFacts } from '../data/claudeMd.ts'
import { Button } from '../ds/atoms/Button'
import { Tabs } from '../ds/molecules/Tabs'
import { Dialog } from '../ds/organisms/Dialog'
import { ClaudeMdCard } from '../features/claudeMd/ClaudeMdCard.tsx'
import { useLeaveGuard } from '../features/claudeMd/useLeaveGuard.ts'
import { Placeholder } from './Placeholder.tsx'
import { ProjectHeader } from './ProjectHeader.tsx'

/**
 * A project's Context tab (product/screens/project-context.md): the CLAUDE.md editor and what else Claude reads.
 * The side column (Folder, Project, Archive or delete) comes with T05.06, the archived view with T05.07.
 */
export function ProjectContext() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const loaded = useLoaded()
  const project = useProject(id)
  const { facts, refresh } = useFolderFacts(project?.id)
  const open = useOpenCounts().byProject[id] ?? 0
  const [dirty, setDirty] = useState(false)
  // Where Juan was going when the Discard question stopped him.
  const [leaving, setLeaving] = useState<string>()
  useLeaveGuard(dirty, setLeaving)
  const stay = useCallback(() => setLeaving(undefined), [])

  if (loaded && !project) return <Placeholder title="Project not found" note="This project is not here any more." />

  const ready = loaded && project !== undefined
  return (
    <>
      <ProjectHeader project={project} facts={facts} claudeHref="#claude-md" />
      <div className="flex flex-col gap-3">
        <Tabs
          label="Project sections"
          active="context"
          tabs={[
            { id: 'board', label: 'Board', count: ready ? open : undefined, href: `/projects/${id}` },
            { id: 'context', label: 'Context', href: `/projects/${id}/context` },
          ]}
        />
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
        </div>
      </div>
      <Dialog
        open={leaving !== undefined}
        role="alertdialog"
        size="confirm"
        title="Discard changes to CLAUDE.md?"
        description="You have changes that are not saved. They are lost if you leave this page."
        onClose={stay}
        footer={
          <>
            <Button variant="ghost" onClick={stay}>Keep editing</Button>
            <Button
              variant="danger"
              onClick={() => {
                const to = leaving
                setDirty(false)
                setLeaving(undefined)
                if (to) navigate(to)
              }}
            >
              Discard
            </Button>
          </>
        }
      />
    </>
  )
}
