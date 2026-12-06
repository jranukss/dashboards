import { useState } from 'react'
import { Outlet, useSearchParams } from 'react-router'
import { AppShell } from '../ds/organisms/AppShell'
import { TaskDrawer } from '../features/drawer/TaskDrawer.tsx'
import { TASK_PARAM } from '../features/drawer/useOpenTask.ts'
import { useSessionEvents } from '../features/claude/useSessionEvents.ts'
import { useRepliedToasts } from '../features/drawer/useRepliedToasts.ts'
import { CommandBarProvider } from '../features/command-bar/CommandBarProvider.tsx'
import { AddTaskProvider } from '../features/dialogs/AddTaskProvider.tsx'
import { NewProjectProvider } from '../features/dialogs/NewProjectProvider.tsx'
import { ToastRegion } from '../features/toasts/ToastRegion.tsx'
import { QuitAndStopHost } from '../features/helper/QuitAndStopHost.tsx'
import { UpdateBanner } from '../features/helper/UpdateBanner.tsx'
import { useRestartedToast } from '../features/helper/useRestartedToast.ts'
import { ConnectionBanner } from './ConnectionBanner.tsx'
import { Providers } from './providers.tsx'
import { useInAppLinks } from './inAppLinks.ts'
import { useRouteFocus } from './useRouteFocus.ts'
import { SidebarContainer } from './SidebarContainer.tsx'

/** The frame of every app page: providers, the shell with the live sidebar, the page in `main`, and the toast region. */
export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  // Choosing a row removes the focused link from the page, so focus goes to the page itself.
  const closeMenu = () => {
    setMenuOpen(false)
    document.getElementById('cc-main')?.focus()
  }
  const onPageClick = useInAppLinks()
  useRouteFocus()
  useRepliedToasts()
  useRestartedToast()
  useSessionEvents()
  const drawerOpen = useSearchParams()[0].has(TASK_PARAM)
  return (
    <Providers>
      <NewProjectProvider onDone={() => setMenuOpen(false)}>
        <AddTaskProvider>
          <CommandBarProvider>
            <AppShell banner={
                <>
                  <ConnectionBanner />
                  <UpdateBanner />
                </>
              } menuOpen={menuOpen} onMenuToggle={setMenuOpen} sidebar={<SidebarContainer onNavigate={closeMenu} />}>
              {/* `contents` keeps the wrapper out of the shell's column; it only catches the page's links. */}
              <div className="contents" onClick={onPageClick}>
                <Outlet />
                <TaskDrawer />
              </div>
            </AppShell>
          </CommandBarProvider>
        </AddTaskProvider>
      </NewProjectProvider>
      <QuitAndStopHost />
      <ToastRegion drawerOpen={drawerOpen} />
    </Providers>
  )
}
