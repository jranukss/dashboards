import { useState } from 'react'
import { useTheme } from '../theme'
import { AppShell } from '../organisms/AppShell'
import { Banner } from '../organisms/Banner'
import { Sidebar } from '../organisms/Sidebar'

const here = '/__ds'
const nav = [
  { id: 'home', label: 'Home', icon: 'home' as const, href: here },
  { id: 'due', label: 'Due dates', icon: 'calendar' as const, href: here },
  { id: 'general', label: 'General tasks', icon: 'list' as const, meta: 3, href: here },
]
const projects = [{ id: 'acme', name: 'Acme portal', color: 'teal', count: 5, href: here }]

/** What each AppShell frame in the gallery shows (`/__ds?shell=wide|narrow|open`). It follows the Windows colour scheme, like the app. */
export default function ShellFrame() {
  useTheme('system')
  const [open, setOpen] = useState(new URLSearchParams(location.search).get('shell') === 'open')
  return (
    <AppShell
      title="Command Center"
      menuOpen={open}
      onMenuToggle={setOpen}
      sidebar={<Sidebar active="home" nav={nav} projects={projects} settingsHref={here} />}
      banner={<Banner title="This project is archived.">Its tasks are read-only.</Banner>}
    >
      <h1 className="display">Home</h1>
      <p className="body">The page sits in the padded main column. Pages never set their own outer padding.</p>
    </AppShell>
  )
}
