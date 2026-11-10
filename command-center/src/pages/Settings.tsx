import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { useMachineReport } from '../app/useMachineReport.ts'
import { useFields, useLoaded, useProjects } from '../data/cache.ts'
import { Skeleton } from '../ds/atoms/Skeleton'
import { Banner } from '../ds/organisms/Banner'
import { PageHeader } from '../ds/organisms/PageHeader'
import { MachineCard } from '../features/settings/MachineCard.tsx'
import { AppearanceCard, ClaudeCard, ModelCard, OpeningCard } from '../features/settings/SettingsCards.tsx'
import { useSettingsSave } from '../features/settings/useSettingsSave.ts'

const CLI_MISSING = "Claude CLI not found. Starting tasks in Claude and the Weekly sync Assistant won't work until it is installed. Install Claude Code, then press Check again."

/**
 * Settings (product/screens/settings.md): what Command Center found on this machine, and the choices that save as they
 * change. The sidebar's status lines link to `#machine`, which this page scrolls to and focuses.
 */
export function Settings() {
  const report = useMachineReport()
  const loaded = useLoaded()
  const settings = useFields().settings
  const { active } = useProjects()
  const { saved, save } = useSettingsSave(settings)
  const { hash, key } = useLocation()
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1))
    if (!target) return
    target.scrollIntoView()
    target.focus({ preventScroll: true })
  }, [hash, key])

  const cliMissing = report?.rows.some((r) => r.id === 'claude-cli' && r.state !== 'found')
  const ready = loaded && settings !== undefined
  return (
    <>
      <PageHeader title="Settings" meta="Saved on this computer in data/." />
      <div className="flex max-w-[840px] flex-col gap-6">
        {cliMissing && <Banner tone="warning">{CLI_MISSING}</Banner>}
        <MachineCard report={report} />
        {ready ? (
          <>
            <OpeningCard settings={settings} saved={saved} save={save} report={report} />
            <ClaudeCard projects={active} />
            <ModelCard settings={settings} saved={saved} save={save} />
            <AppearanceCard settings={settings} saved={saved} save={save} />
          </>
        ) : (
          <section className="cc-card cc-panel" aria-busy="true" aria-label="Loading settings">
            <Skeleton lines={5} height={16} />
          </section>
        )}
      </div>
    </>
  )
}
