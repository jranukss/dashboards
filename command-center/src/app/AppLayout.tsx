import { useState } from 'react'
import { Outlet } from 'react-router'
import { AppShell } from '../ds/organisms/AppShell'
import { Providers } from './providers.tsx'
import { SidebarContainer } from './SidebarContainer.tsx'

/** The frame of every app page: providers, the shell with the live sidebar, and the page in `main`. */
export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <Providers>
      <AppShell menuOpen={menuOpen} onMenuToggle={setMenuOpen} sidebar={<SidebarContainer onNavigate={() => setMenuOpen(false)} />}>
        <Outlet />
      </AppShell>
    </Providers>
  )
}
