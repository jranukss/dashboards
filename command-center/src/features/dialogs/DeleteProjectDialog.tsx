import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { Project } from '../../../shared/model.ts'
import { useToday } from '../../app/today.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { Dialog } from '../../ds/organisms/Dialog'
import { archiveFacts } from '../archive/archiveFacts.ts'
import { useProjectTasks } from '../archive/useProjectTasks.ts'
import { useRunningSessions } from '../archive/useRunningSessions.ts'
import { deleteProject } from '../projectContext/projectDelete.ts'

const WAIT_REASON = 'Waiting for the background runs to stop.'

/**
 * The "Delete ‹project›?" alertdialog (product/screens/dialogs.md, flows/delete-project.md): says what is removed, with real
 * counts, and that the folder stays. Focus starts on Cancel; nothing is removed until Delete project is pressed.
 */
export function DeleteProjectDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const navigate = useNavigate()
  const gate = useSaveGate()
  const tasks = useProjectTasks(project.id)
  const sessions = archiveFacts(tasks, new Date(`${useToday()}T00:00:00`), useRunningSessions(project.id)).sessions
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const removed = tasks.length === 0
    ? `${project.name} is removed from Command Center.`
    : `${project.name} and its ${tasks.length === 1 ? '1 task is' : `${tasks.length} tasks are`} removed from Command Center.`
  const description = `${removed} The folder and its files stay on disk.${sessions > 0 ? ` ${sessions === 1 ? '1 Claude session stops.' : `${sessions} Claude sessions stop.`}` : ''}`

  async function confirm() {
    setBusy(true)
    setError(undefined)
    const reply = await deleteProject(project, navigate)
    setBusy(false)
    if (reply.kind === 'refused') setError(reply.error)
    else if (reply.kind === 'unreachable') setError(CANNOT_SAVE_REASON)
    else onClose()
  }

  return (
    <Dialog
      size="confirm"
      role="alertdialog"
      title={`Delete ${project.name}?`}
      description={description}
      error={error}
      closeReason={busy ? WAIT_REASON : undefined}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" disabledReason={busy ? WAIT_REASON : undefined} onClick={onClose}>Cancel</Button>
          <Button variant="danger" icon="trash" loading={busy} {...gate} onClick={() => void confirm()}>Delete project</Button>
        </>
      }
    />
  )
}
