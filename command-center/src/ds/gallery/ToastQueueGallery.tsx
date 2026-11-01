import { useState } from 'react'
import { Button } from '../atoms/Button'
import { ToastRegion } from '../../features/toasts/ToastRegion.tsx'
import { toast, useToast } from '../../features/toasts/useToast.ts'
import { Section, State } from './parts'

/** Fires every kind of toast into the real region, for QA and the T04.02 screenshots (dev only). */
export function ToastQueueGallery() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { questionCount } = useToast()
  const undo = (refused: boolean) => () => toast({ tone: 'success', text: 'Deleted “1:1 with Kevin”', action: { label: 'Undo', run: () => (refused ? Promise.resolve({ kind: 'conflict', conflict: { current: [] } } as const) : undefined) } })
  const ask = (count: number) => () => questionCount({ count, project: 'Dashboards', respond: () => toast({ tone: 'info', text: 'Respond pressed' }) })
  return (
    <Section id="ds-toast-queue" title="Toast queue">
      <State label="Fire a toast">
        <Button variant="secondary" onClick={() => toast({ tone: 'success', text: 'Copied path' })}>Copied path</Button>
        <Button variant="secondary" onClick={undo(false)}>Deleted task, Undo</Button>
        <Button variant="secondary" onClick={undo(true)}>Deleted task, Undo refused</Button>
        <Button variant="secondary" onClick={() => toast({ tone: 'success', text: 'Task added to Dashboards · Pending', action: { label: 'View', run: () => undefined } })}>Task added, View</Button>
        <Button variant="secondary" onClick={() => toast({ tone: 'warning', text: 'Could not reach the folder' })}>Warning</Button>
        <Button variant="secondary" onClick={ask(1)}>One question</Button>
        <Button variant="secondary" onClick={ask(3)}>Three questions</Button>
        <Button variant="secondary" onClick={ask(0)}>No questions</Button>
        <Button variant="secondary" onClick={() => setDrawerOpen(!drawerOpen)}>{drawerOpen ? 'Drawer closed' : 'Drawer open'}</Button>
      </State>
      <ToastRegion drawerOpen={drawerOpen} />
    </Section>
  )
}
