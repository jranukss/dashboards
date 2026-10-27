import { useState } from 'react'
import { Outlet } from 'react-router'
import { AppShell } from '../ds/organisms/AppShell'
import { ToastRegion } from '../features/toasts/ToastRegion.tsx'
import { Providers } from './providers.tsx'
import { SidebarContainer } from './SidebarContainer.tsx'

/** The frame of every app page: providers, the shell with the live sidebar, the page in `main`, and the toast region. */
export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  // Choosing a row removes the focused link from the page, so focus goes to the page itself.
  const closeMenu = () => {
    setMenuOpen(false)
    document.getElementById('cc-main')?.focus()
  }
  return (
    <Providers>
      <AppShell menuOpen={menuOpen} onMenuToggle={setMenuOpen} sidebar={<SidebarContainer onNavigate={closeMenu} />}>
        <Outlet />
      </AppShell>
      <ToastRegion />
    </Providers>
  )
}
