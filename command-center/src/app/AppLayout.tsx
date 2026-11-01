import { useState } from 'react'
import { Outlet } from 'react-router'
import { AppShell } from '../ds/organisms/AppShell'
import { AddTaskProvider } from '../features/dialogs/AddTaskProvider.tsx'
import { NewProjectProvider } from '../features/dialogs/NewProjectProvider.tsx'
import { ToastRegion } from '../features/toasts/ToastRegion.tsx'
import { ConnectionBanner } from './ConnectionBanner.tsx'
import { Providers } from './providers.tsx'
import { useInAppLinks } from './inAppLinks.ts'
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
  return (
    <Providers>
      <NewProjectProvider onDone={() => setMenuOpen(false)}>
        <AddTaskProvider>
          <AppShell banner={<ConnectionBanner />} menuOpen={menuOpen} onMenuToggle={setMenuOpen} sidebar={<SidebarContainer onNavigate={closeMenu} />}>
            {/* `contents` keeps the wrapper out of the shell's column; it only catches the page's links. */}
            <div className="contents" onClick={onPageClick}>
              <Outlet />
            </div>
          </AppShell>
        </AddTaskProvider>
      </NewProjectProvider>
      <ToastRegion />
    </Providers>
  )
}
