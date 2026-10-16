import { useStore } from '../state/store'
import type { Status } from '../state/types'
import { Button, Icon } from '../components/ui'
import { Board } from './ProjectBoard'

const GENERAL_STATUSES: Status[] = ['pending', 'in_progress', 'done']

/** Tasks that do not belong to a project. You own them; Claude helps through a saved conversation. */
export function GeneralTasksView() {
  const s = useStore()

  return (
    <div className="flex flex-col gap-5 px-4 py-6 sm:px-8 sm:py-7">
      <header className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1">
          <h1 className="m-0 text-[26px] font-bold tracking-tight">General tasks</h1>
          <p className="m-0 text-sm text-ink-2">Things that don’t belong to a project. Talk any of them through with Claude; the conversation is saved with the task.</p>
        </div>
        <Button variant="primary" onClick={() => s.setDialog({ type: 'addTask', preset: { general: true } })}>
          <Icon name="plus" />
          Add task
        </Button>
      </header>

      <Board statuses={GENERAL_STATUSES} />
    </div>
  )
}
