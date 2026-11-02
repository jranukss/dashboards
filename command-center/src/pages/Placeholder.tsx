import { Button } from '../ds/atoms/Button'
import { PageHeader } from '../ds/organisms/PageHeader'
import { useAddTaskDialog } from '../features/dialogs/useAddTaskDialog.ts'
import type { AddTaskPreset } from '../features/dialogs/useAddTaskDialog.ts'

/**
 * A page whose contents a later epic builds; the shell and the sidebar are already live. `addTask` gives it the
 * header's Add task button, opening the dialog with that preset.
 */
export function Placeholder({ title, epic, note, addTask }: { title: string; epic?: string; note?: string; addTask?: AddTaskPreset }) {
  const { openAddTask } = useAddTaskDialog()
  return (
    <PageHeader
      title={title}
      meta={note ?? `This page is built in ${epic}.`}
      actions={addTask && <Button variant="primary" icon="plus" onClick={() => openAddTask(addTask)}>Add task</Button>}
    />
  )
}
