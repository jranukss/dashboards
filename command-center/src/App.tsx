import { useEffect, useState } from 'react'
import { StoreProvider, useStore } from './state/store'
import { Sidebar } from './components/Sidebar'
import { SystemNotifications, Toasts } from './components/Notifications'
import { IconButton } from './components/ui'
import { Home } from './views/Home'
import { ProjectBoard } from './views/ProjectBoard'
import { DueDatesView } from './views/DueDates'
import { GeneralTasksView } from './views/GeneralTasks'
import { NotebookView } from './views/Notebook'
import { CommandBar } from './features/CommandBar'
import { AddTaskDialog } from './features/AddTaskDialog'
import { RunClaudeDialog } from './features/RunClaudeDialog'
import { NewProjectDialog } from './features/NewProjectDialog'
import { TaskDrawer } from './features/TaskDrawer'

function Shell() {
  const s = useStore()
  const [menu, setMenu] = useState(false)

  // Ctrl/Cmd+K opens the command bar from anywhere.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        s.setDialog({ type: 'command' })
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [s])

  return (
    <div className="flex h-full">
      <div className="hidden w-[244px] flex-none lg:block">
        <Sidebar />
      </div>
      {menu && (
        <div className="fixed inset-0 z-30 bg-ink/30 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="cc-in h-full w-[280px] max-w-[85vw]">
            <Sidebar onNavigate={() => setMenu(false)} />
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-surface px-3 py-1 lg:hidden">
          <IconButton label="Open menu" icon="menu" onClick={() => setMenu(true)} />
          <span className="font-bold">Command Center</span>
        </div>
        {s.view.name === 'home' && <Home />}
        {s.view.name === 'project' && <ProjectBoard key={s.view.projectId} projectId={s.view.projectId} tab={s.view.tab} />}
        {s.view.name === 'due' && <DueDatesView />}
        {s.view.name === 'general' && <GeneralTasksView />}
        {s.view.name === 'notebook' && <NotebookView key={s.view.notebookId} notebookId={s.view.notebookId} />}
      </main>

      {s.taskId && <TaskDrawer key={s.taskId} taskId={s.taskId} />}
      {s.dialog?.type === 'command' && <CommandBar initial={s.dialog.text} />}
      {s.dialog?.type === 'addTask' && <AddTaskDialog preset={s.dialog.preset} />}
      {s.dialog?.type === 'run' && <RunClaudeDialog taskId={s.dialog.taskId} prompt={s.dialog.prompt} />}
      {s.dialog?.type === 'project' && <NewProjectDialog />}

      <SystemNotifications />
      <Toasts />
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  )
}
