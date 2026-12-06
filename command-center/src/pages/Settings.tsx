import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { fetchHost } from '../data/api.ts'
import { useMachineReport } from '../app/useMachineReport.ts'
import { useFields, useLoaded, useProjects } from '../data/cache.ts'
import { Skeleton } from '../ds/atoms/Skeleton'
import { Banner } from '../ds/organisms/Banner'
import { PageHeader } from '../ds/organisms/PageHeader'
import { MachineCard } from '../features/settings/MachineCard.tsx'
import { AppearanceCard, ClaudeCard, ModelCard } from '../features/settings/SettingsCards.tsx'
import { useSettingsSave } from '../features/settings/useSettingsSave.ts'

const CLI_MISSING = "Claude CLI not found. Starting tasks in Claude and the Weekly sync Assistant won't work until it is installed. Install Claude Code, then press Check again."

/** The folder the server keeps its data in (`GET /api/host`), for the header; undefined until it answers, and for good when it does not. */
function useDataFolder(): string | undefined {
  const [folder, setFolder] = useState<string>()
  useEffect(() => {
    void fetchHost().then((info) => setFolder(info.dataPath), () => {})
  }, [])
  return folder
}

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

  const dataFolder = useDataFolder()
  const cliMissing = report?.rows.some((r) => r.id === 'claude-cli' && r.state !== 'found')
  const ready = loaded && settings !== undefined
  return (
    <>
      <PageHeader title="Settings" meta={dataFolder ? `Saved on this computer in ${dataFolder}.` : 'Saved on this computer.'} />
      <div className="flex max-w-[840px] flex-col gap-6">
        {cliMissing && <Banner tone="warning">{CLI_MISSING}</Banner>}
        <MachineCard report={report} />
        {ready ? (
          <>
            <ClaudeCard projects={active} settings={settings} saved={saved} save={save} />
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
