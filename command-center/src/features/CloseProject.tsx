import { useState } from 'react'
import { useStore } from '../state/store'
import { Button, Icon, Modal } from '../components/ui'

/** "Archive project" with a confirmation that says what stays and what pauses. */
export function CloseProjectButton({ projectId, className }: { projectId: string; className?: string }) {
  const s = useStore()
  const [confirm, setConfirm] = useState(false)
  const project = s.projects.find((p) => p.id === projectId)
  if (!project || project.closedAt) return null

  const tasks = s.tasks.filter((t) => t.projectId === projectId)
  const open = tasks.filter((t) => t.status !== 'done').length
  const working = tasks.filter((t) => t.status === 'in_progress' && t.owner === 'claude' && t.session).length
  const waiting = tasks.filter((t) => t.status === 'waiting').length
  const prs = s.git[projectId]?.prs.filter((p) => p.state === 'open').length ?? 0
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

  const close = () => {
    s.closeProject(projectId)
    setConfirm(false)
    s.setView({ name: 'home' })
    s.toast(`Archived ${project.name}`, 'ok', { label: 'Undo', run: () => s.reopenProject(projectId) })
  }

  return (
    <>
      <Button className={className} onClick={() => setConfirm(true)}>
        <Icon name="folder" />
        Archive project
      </Button>
      {confirm && (
        <Modal
          title={`Archive ${project.name}?`}
          onClose={() => setConfirm(false)}
          width={480}
          footer={
            <>
              <Button onClick={() => setConfirm(false)}>Cancel</Button>
              <Button variant="primary" onClick={close}>
                Archive project
              </Button>
            </>
          }
        >
          <p className="m-0 text-sm leading-relaxed text-ink-2">
            It leaves the sidebar, Home and Due dates. Nothing is deleted: tasks, pull requests and the folder all stay, and you can unarchive it from <b>Archived projects</b> in the sidebar.
          </p>
          {(open > 0 || working > 0 || waiting > 0 || prs > 0) && (
            <ul className="m-0 flex list-disc flex-col gap-1 rounded-[10px] bg-app py-3 pr-3 pl-8 text-sm text-ink-2">
              {open > 0 && <li>{plural(open, 'open task stays', 'open tasks stay')} as they are</li>}
              {working > 0 && <li>{plural(working, 'Claude session is', 'Claude sessions are')} paused until you unarchive it</li>}
              {waiting > 0 && <li>{plural(waiting, 'question from Claude stops', 'questions from Claude stop')} showing in Waiting for you</li>}
              {prs > 0 && <li>{plural(prs, 'open pull request stays', 'open pull requests stay')} open on GitHub</li>}
            </ul>
          )}
        </Modal>
      )}
    </>
  )
}
