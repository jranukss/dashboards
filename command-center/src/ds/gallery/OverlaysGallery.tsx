import { useState } from 'react'
import { Button } from '../atoms/Button'
import { IconButton } from '../atoms/IconButton'
import { LiveDot } from '../atoms/LiveDot'
import { StatusBadge } from '../atoms/StatusBadge'
import { Tag } from '../atoms/Tag'
import { TextArea } from '../atoms/TextArea'
import { TextInput } from '../atoms/TextInput'
import { Field } from '../molecules/Field'
import { Menu } from '../molecules/Menu'
import { Banner } from '../organisms/Banner'
import { Dialog } from '../organisms/Dialog'
import { Drawer } from '../organisms/Drawer'
import { Section, State } from './parts'

const none = () => {}
const cancel = <Button variant="ghost" onClick={none}>Cancel</Button>
const lines = Array.from({ length: 12 }, (_, i) => `Line ${i + 1} of a long conversation that scrolls inside the body while the header and the footer stay.`)

/** Where the real (floating) Dialog and Drawer open from, so the gallery can show focus and Escape for real. */
function Live() {
  const [open, setOpen] = useState<'form' | 'destructive' | 'drawer' | null>(null)
  const close = () => setOpen(null)
  return (
    <>
      <Button onClick={() => setOpen('form')}>Open dialog</Button>
      <Button onClick={() => setOpen('destructive')}>Open destructive dialog</Button>
      <Button onClick={() => setOpen('drawer')}>Open drawer</Button>
      <Dialog
        title="Quick task"
        description="It goes to Pending."
        size="form"
        open={open === 'form'}
        onClose={close}
        footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button variant="primary" onClick={close}>Save task</Button></>}
      >
        <Field label="Task name" htmlFor="ds-live-title"><TextInput id="ds-live-title" /></Field>
        <Field label="More details" htmlFor="ds-live-details"><TextArea id="ds-live-details" rows={3} /></Field>
      </Dialog>
      <Dialog
        title="Delete Playground?"
        description="Its 14 tasks are deleted too. You can undo this for a few seconds."
        size="confirm"
        role="alertdialog"
        open={open === 'destructive'}
        onClose={close}
        footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button variant="danger" onClick={close}>Delete project</Button></>}
      />
      <Drawer
        title="Write onboarding checklist"
        eyebrow={<StatusBadge status="pending" />}
        titleAction={<IconButton icon="pen" label="Edit title" variant="ghost" size="sm" />}
        open={open === 'drawer'}
        onClose={close}
        footer={<Button variant="ghost" onClick={close}>Close</Button>}
      >
        <Field label="Reply" htmlFor="ds-live-reply"><TextArea id="ds-live-reply" rows={3} /></Field>
        <Menu label="More actions" items={[{ label: 'Copy link', onSelect: none }, { label: 'Copy title', onSelect: none }, { label: 'Print', onSelect: none }]}>More actions</Menu>
      </Drawer>
    </>
  )
}

/** The T03.10 Dialog and Drawer, each state inline in the page flow, and the live ones that float. */
export function OverlaysGallery() {
  return (
    <>
      <Section id="ds-dialog" title="Dialog">
        <State label="The real thing, floating over the page: Open dialog (focus starts on Task name, Tab stays inside, Escape closes, a scrim click closes only while nothing is typed), the destructive one (focus starts on Cancel) and the drawer">
          <Live />
        </State>
        <State label="Confirm, 480 px: title, description, footer with Cancel then the primary">
          <div className="ds-gallery__overlay">
            <Dialog inline size="confirm" title="Archive Playground?" description="It leaves the board list. Its tasks stay and turn read-only." onClose={none} footer={<>{cancel}<Button variant="primary">Archive project</Button></>} />
          </div>
        </State>
        <State label="Destructive: role alertdialog, danger primary, focus starts on Cancel">
          <div className="ds-gallery__overlay">
            <Dialog inline size="confirm" role="alertdialog" title="Remove Command Center's hooks?" description="Claude Code stops reporting to this app." onClose={none} footer={<>{cancel}<Button variant="danger">Remove hooks</Button></>} />
          </div>
        </State>
        <State label="Form, 560 px, with a field">
          <div className="ds-gallery__overlay">
            <Dialog inline size="form" title="New project" onClose={none} footer={<>{cancel}<Button variant="primary">Create project</Button></>}>
              <Field label="Name" htmlFor="ds-dlg-name" hint="Shown in the sidebar"><TextInput id="ds-dlg-name" defaultValue="Acme portal" /></Field>
            </Dialog>
          </div>
        </State>
        <State label="Invalid: Field errors, the primary stays enabled">
          <div className="ds-gallery__overlay">
            <Dialog inline size="form" title="New project" onClose={none} footer={<>{cancel}<Button variant="primary">Create project</Button></>}>
              <Field label="Name" htmlFor="ds-dlg-invalid" error="Give the project a name."><TextInput id="ds-dlg-invalid" /></Field>
            </Dialog>
          </div>
        </State>
        <State label="Submitting: the primary is loading, the fields are read-only">
          <div className="ds-gallery__overlay">
            <Dialog inline size="form" title="New project" onClose={none} footer={<>{cancel}<Button variant="primary" loading>Create project</Button></>}>
              <Field label="Name" htmlFor="ds-dlg-busy"><TextInput id="ds-dlg-busy" defaultValue="Acme portal" readOnly /></Field>
            </Dialog>
          </div>
        </State>
        <State label="Server refused: an inline alert at the top, the typed values are kept">
          <div className="ds-gallery__overlay">
            <Dialog inline size="form" title="Add task" error="The server could not save this task. Try again." onClose={none} footer={<>{cancel}<Button variant="primary">Add task</Button></>}>
              <Field label="Task title" htmlFor="ds-dlg-refused"><TextInput id="ds-dlg-refused" defaultValue="Write onboarding checklist" /></Field>
            </Dialog>
          </div>
        </State>
        <State label="Bare, 760 px: no header or Close; the title is only its accessible name (the command bar)">
          <div className="ds-gallery__overlay">
            <Dialog inline bare size="command" title="Command bar">
              <TextInput aria-label="Type a command" placeholder="Add a task, open a project, ask Claude…" />
            </Dialog>
          </div>
        </State>
        <State label="Narrow: below 768 px the dialog becomes a bottom sheet and the footer buttons fill the row (shown when the window is narrow; open the live dialog above)">
          <p className="small ds-gallery__muted">Resize to 360 px and press Open dialog.</p>
        </State>
      </Section>

      <Section id="ds-drawer" title="Drawer">
        <State label="Open: eyebrow, title with the Edit pen, scrolling body and a fixed footer">
          <div className="ds-gallery__overlay">
            <Drawer
              inline
              eyebrow={<><StatusBadge status="waiting" /><Tag tone="claude">Claude</Tag></>}
              titleAction={<IconButton icon="pen" label="Edit title" variant="ghost" size="sm" />}
              title="Write onboarding checklist"
              onClose={none}
              footer={<><Button variant="primary">Save</Button><Button variant="ghost">Cancel</Button></>}
            >
              <Field label="Task details" htmlFor="ds-drw-details"><TextArea id="ds-drw-details" rows={3} defaultValue="List the accounts a new hire needs." /></Field>
            </Drawer>
          </div>
        </State>
        <State label="Loading: a skeleton in the body, aria-busy">
          <div className="ds-gallery__overlay">
            <Drawer inline loading title="Loading task" onClose={none} />
          </div>
        </State>
        <State label="Read-only (an archived project): the notice above the content, the fields not editable">
          <div className="ds-gallery__overlay">
            <Drawer inline eyebrow={<StatusBadge status="done" />} title="Renew the staging certificate" onClose={none}>
              <Banner title="This project is archived.">Its tasks are read-only.</Banner>
              <Field label="Task notes" htmlFor="ds-drw-ro"><TextArea id="ds-drw-ro" rows={2} defaultValue="Done last quarter." readOnly /></Field>
            </Drawer>
          </div>
        </State>
        <State label="Live: Claude is working, the eyebrow shows the live dot and the body updates in place">
          <div className="ds-gallery__overlay">
            <Drawer inline eyebrow={<><StatusBadge status="progress" /><LiveDot /><span className="small">Claude is working</span></>} title="Wire calendar refresh" onClose={none}>
              <p className="body">Reading the calendar module.</p>
            </Drawer>
          </div>
        </State>
        <State label="Overflow: the body scrolls, the header and the footer stay">
          <div className="ds-gallery__overlay ds-gallery__overlay--short">
            <Drawer inline title="Plan the week" onClose={none} footer={<Button variant="primary">Send</Button>}>
              {lines.map((l) => <p key={l} className="body">{l}</p>)}
              <Field label="Reply" htmlFor="ds-drw-overflow"><TextArea id="ds-drw-overflow" rows={2} /></Field>
            </Drawer>
          </div>
        </State>
        <State label="Narrow: below 768 px the drawer is full width without a radius (open the live drawer above at 360 px)">
          <p className="small ds-gallery__muted">Resize to 360 px and press Open drawer.</p>
        </State>
      </Section>
    </>
  )
}
