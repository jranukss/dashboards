import { useEffect, useRef, useState } from 'react'
import { TextInput } from '../atoms/TextInput'
import { Select } from '../atoms/Select'
import { DateInput } from '../atoms/DateInput'
import { Combobox } from '../molecules/Combobox'
import { Field } from '../molecules/Field'
import { Menu, type MenuItem } from '../molecules/Menu'
import { NavItem } from '../molecules/NavItem'
import { Segmented } from '../molecules/Segmented'
import { SwatchGroup } from '../molecules/SwatchGroup'
import { Tabs } from '../molecules/Tabs'
import { projectColors, type ProjectColor } from '../model'
import { Section, State } from './parts'

const projects = [
  { value: 'acme', label: 'Acme portal', color: 'teal' },
  { value: 'globex', label: 'Globex billing', color: 'rose' },
  { value: 'initech', label: 'Initech reports', color: 'amber' },
  { value: 'umbrella', label: 'Umbrella docs', color: 'violet' },
  { value: 'playground', label: 'Playground', color: 'cobalt' },
  { value: 'hooli', label: 'Hooli search', color: 'green' },
]
const manyProjects = Array.from({ length: 40 }, (_, i) => ({ value: `p${i}`, label: `Project ${i + 1}`, color: projectColors[i % projectColors.length] }))
const priority = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]
const modeItems: MenuItem[] = [
  { heading: 'Permissions' },
  { label: 'Ask', desc: 'Asks before every change', checked: false, onSelect: () => {} },
  { label: 'Accept edits', desc: 'Edits files without asking, asks for commands', checked: true, onSelect: () => {} },
  { label: 'Plan', desc: 'Plans first, changes nothing', checked: false, onSelect: () => {} },
]
const moveItems: MenuItem[] = [
  { heading: 'Move to' },
  { label: 'Pending', icon: 'pen', onSelect: () => {} },
  { label: 'In progress', icon: 'play', hint: 'P', onSelect: () => {} },
  { label: 'Review', icon: 'check', disabled: true },
  { separator: true },
  { label: 'Delete task', icon: 'trash', danger: true, onSelect: () => {} },
]

/** A Combobox that has had `text` typed into it, so the filtered and no-match states are on the page without a keystroke. */
function Typed({ text, id, ...rest }: { text: string; id: string } & Partial<React.ComponentProps<typeof Combobox>>) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const input = box.current?.querySelector('input')
    if (!input) return
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, [text])
  return (
    <div ref={box}>
      <Combobox id={id} options={projects} {...rest} />
    </div>
  )
}

const none = () => {}

/** The T03.04 molecules: Field, Segmented, SwatchGroup, Combobox, Menu, Tabs, NavItem. */
export function MoleculesGallery() {
  const [priorityValue, setPriorityValue] = useState('medium')
  const [colour, setColour] = useState<ProjectColor>('teal')
  const [project, setProject] = useState('')
  const [tab, setTab] = useState('board')
  const [archivedOpen, setArchivedOpen] = useState(false)

  return (
    <>
      <Section id="ds-field" title="Field">
        <State label="Default; with a hint (hint and error are linked with aria-describedby)">
          <div className="ds-gallery__field">
            <Field label="Task title" htmlFor="ds-f-default">
              <TextInput id="ds-f-default" placeholder="Fix the login redirect" />
            </Field>
          </div>
          <div className="ds-gallery__field">
            <Field label="Folder" htmlFor="ds-f-hint" hint="Optional">
              <TextInput id="ds-f-hint" placeholder="C:\code\acme-portal" />
            </Field>
          </div>
        </State>
        <State label="Invalid (danger text with an alert icon; the control is aria-invalid)">
          <div className="ds-gallery__field">
            <Field label="New project name" htmlFor="ds-f-invalid" hint="Shown in the sidebar" error="Give the project a name.">
              <TextInput id="ds-f-invalid" />
            </Field>
          </div>
          <div className="ds-gallery__field">
            <Field label="Billing client" htmlFor="ds-f-select" error="Pick a client.">
              <Select id="ds-f-select" options={['Choose a client', 'Acme', 'Globex']} />
            </Field>
          </div>
        </State>
        <State label="Invalid Combobox: aria-invalid and aria-describedby go on the input">
          <div className="ds-gallery__field">
            <Field label="Project (invalid)" htmlFor="ds-cb-invalid" error="Pick a project.">
              <Combobox id="ds-cb-invalid" options={projects} />
            </Field>
          </div>
        </State>
        <State label="Disabled and read-only follow the control">
          <div className="ds-gallery__field">
            <Field label="Reply" htmlFor="ds-f-disabled">
              <TextInput id="ds-f-disabled" disabled defaultValue="Claude is writing" />
            </Field>
          </div>
          <div className="ds-gallery__field">
            <Field label="Due date (read-only)" htmlFor="ds-f-readonly">
              <DateInput id="ds-f-readonly" value="2026-09-30" onChange={none} disabled />
            </Field>
          </div>
        </State>
      </Section>

      <Section id="ds-segmented" title="Segmented">
        <State label={`Default and selected (raised, with a check); arrow keys move and select · value: ${priorityValue}`}>
          <Segmented label="Priority" options={priority} value={priorityValue} onChange={setPriorityValue} />
        </State>
        <State label="Three options">
          <Segmented label="Sort by" options={[{ value: 'newest', label: 'Newest' }, { value: 'oldest', label: 'Oldest' }, { value: 'priority', label: 'Priority' }]} defaultValue="newest" />
        </State>
        <State label="Disabled (archived)">
          <Segmented label="Priority (archived)" options={priority} defaultValue="high" disabled />
        </State>
        <State label="Narrow: under 400 px the options fill the width (resize the window)">
          <div className="ds-gallery__narrow">
            <Segmented label="Runs in" options={[{ value: 'desktop', label: 'Claude desktop' }, { value: 'terminal', label: 'Terminal' }]} defaultValue="desktop" />
          </div>
        </State>
      </Section>

      <Section id="ds-swatchgroup" title="SwatchGroup">
        <State label={`Default, focus and selected: one Tab stop, arrows move and select · selected: ${colour}`}>
          <SwatchGroup value={colour} onChange={setColour} />
        </State>
        <State label="Disabled (archived project)">
          <SwatchGroup label="Color (archived)" defaultValue="violet" disabled />
        </State>
      </Section>

      <Section id="ds-combobox" title="Combobox">
        <State label="Closed, with a placeholder; the project picker once there are more than 12 projects">
          <div className="ds-gallery__field">
            <Field label="Project" htmlFor="ds-cb-closed">
              <Combobox id="ds-cb-closed" options={projects} value={project} onChange={setProject} />
            </Field>
          </div>
          <div className="ds-gallery__field">
            <Field label="Project (chosen)" htmlFor="ds-cb-chosen">
              <Combobox id="ds-cb-chosen" options={projects} defaultValue="globex" />
            </Field>
          </div>
        </State>
        <State label="Open: every option, the active one highlighted, each with its colour dot">
          <div className="ds-gallery__field ds-gallery__reserve">
            <Field label="Project (open)" htmlFor="ds-cb-open">
              <Combobox id="ds-cb-open" options={projects} defaultOpen />
            </Field>
          </div>
        </State>
        <State label="Filtered: &quot;gl&quot; typed">
          <div className="ds-gallery__field ds-gallery__reserve">
            <Field label="Project (filtered)" htmlFor="ds-cb-filtered">
              <Typed id="ds-cb-filtered" text="gl" />
            </Field>
          </div>
        </State>
        <State label="No match: &quot;zzz&quot; typed shows &quot;No project matches&quot;; Escape closes it and keeps the text">
          <div className="ds-gallery__field ds-gallery__reserve">
            <Field label="Project (no match)" htmlFor="ds-cb-none">
              <Typed id="ds-cb-none" text="zzz" />
            </Field>
          </div>
        </State>
        <State label="Disabled">
          <div className="ds-gallery__field">
            <Field label="Project (disabled)" htmlFor="ds-cb-disabled">
              <Combobox id="ds-cb-disabled" options={projects} disabled defaultValue="acme" />
            </Field>
          </div>
        </State>
        <State label="40 options: the list scrolls and the active option stays in view">
          <div className="ds-gallery__field">
            <Field label="Project (40)" htmlFor="ds-cb-many">
              <Combobox id="ds-cb-many" options={manyProjects} />
            </Field>
          </div>
        </State>
      </Section>

      <Section id="ds-menu" title="Menu">
        <State label="Closed: an icon button (the ⋯ and the card grip) and a labelled button">
          <Menu label="More actions" icon="dots" variant="ghost" items={moveItems} />
          <Menu label="Options" items={moveItems}>Weekly options</Menu>
        </State>
        <State label="Open: heading, items with icons and a hint, a disabled item, a separator and a danger item (Enter opens on the first item; arrows, Home, End; Escape returns focus)">
          <div className="ds-gallery__reserve ds-gallery__reserve--menu">
            <Menu label="Move task" icon="grip" items={moveItems} defaultOpen />
          </div>
        </State>
        <State label="Open, aligned to the end of a trigger at the right edge">
          <div className="ds-gallery__reserve ds-gallery__reserve--menu ds-gallery__end">
            <Menu label="More weekly sync actions" icon="dots" variant="ghost" align="end" defaultOpen items={[{ label: 'Assistant instructions', icon: 'spark', onSelect: () => {} }, { label: 'Clients', icon: 'book', onSelect: () => {} }]} />
          </div>
        </State>
        <State label="Radio menu with descriptions (the composer pills): Enter opens on the checked item, the check marks the chosen one">
          <div className="ds-gallery__reserve ds-gallery__reserve--menu">
            <Menu label="Accept edits" icon="lock" showLabel triggerLabel="Accept edits, permission mode" items={modeItems} defaultOpen />
          </div>
        </State>
        <State label="Opens upwards (placement up), and a disabled trigger">
          <div className="ds-gallery__edge">
            <Menu label="Sonnet" size="sm" placement="up" triggerClassName="cc-pill" triggerLabel="Sonnet, model" items={modeItems} />
          </div>
          <Menu label="Model" disabled items={modeItems} />
        </State>
        <State label="Placement: closed buttons at the right edge and the bottom of the window; the list opens inside the window, above when there is more room, and is not clipped by a scrolling container">
          <div className="ds-gallery__end ds-gallery__edge">
            <Menu label="Menu at the right edge" icon="dots" variant="ghost" items={moveItems} />
          </div>
          <div className="ds-gallery__scroller">
            <Menu label="Menu in a scrolling container" icon="dots" variant="ghost" items={moveItems} />
          </div>
        </State>
      </Section>

      <Section id="ds-tabs" title="Tabs">
        <State label={`Links (each tab has a URL): a nav with aria-current; counts are read as "5 open tasks" · active: ${tab}`}>
          <Tabs
            label="Project sections"
            active={tab}
            onChange={setTab}
            tabs={[
              { id: 'board', label: 'Board', count: 5, href: '#ds-tabs' },
              { id: 'context', label: 'Context', href: '#ds-tabs' },
            ]}
          />
        </State>
        <State label="Tablist (no URLs): arrows, Home and End move and select">
          <Tabs label="Views" tabs={[{ id: 'a', label: 'Open', count: 12 }, { id: 'b', label: 'Done' }, { id: 'c', label: 'All' }]} />
        </State>
      </Section>

      <Section id="ds-navitem" title="NavItem">
        <State label="Default, active (aria-current), hover and focus (point at or Tab to them); counts read with their meaning">
          <nav aria-label="Main (sample)" className="ds-gallery__rail">
            <NavItem label="Home" icon="home" href="#ds-navitem" active />
            <NavItem label="All tasks" icon="notes" meta={18} metaLabel="open tasks" href="#ds-navitem" />
            <NavItem label="Playground" color="teal" meta={5} metaLabel="open tasks" href="#ds-navitem" />
          </nav>
        </State>
        <State label="Overdue count: red and with an alert icon, never colour alone">
          <nav aria-label="Due (sample)" className="ds-gallery__rail">
            <NavItem label="Due dates" icon="calendar" meta={2} metaLabel="due today or overdue" metaTone="danger" href="#ds-navitem" />
            <NavItem label="Due dates (active)" icon="calendar" meta={2} metaLabel="due today or overdue" metaTone="danger" href="#ds-navitem" active />
          </nav>
        </State>
        <State label="Muted (New project), disclosure with aria-expanded, faded (archived)">
          <nav aria-label="Projects (sample)" className="ds-gallery__rail">
            <NavItem label="New project" icon="plus" muted onClick={none} />
            <NavItem label="Archived projects" icon={archivedOpen ? 'chevronDown' : 'chevron'} meta={2} metaLabel="archived" muted expanded={archivedOpen} controls="ds-nav-archived" onClick={() => setArchivedOpen(!archivedOpen)} />
            {archivedOpen ? (
              <div id="ds-nav-archived">
                <NavItem label="Old marketing site" color="rose" faded href="#ds-navitem" />
                <NavItem label="Demo" color="green" faded href="#ds-navitem" />
              </div>
            ) : null}
          </nav>
        </State>
        <State label="Overflow: a long name is cut with an ellipsis; the full name is the tooltip">
          <nav aria-label="Long name (sample)" className="ds-gallery__rail">
            <NavItem label="Acme customer portal: single sign-on and the billing rewrite" title="Acme customer portal: single sign-on and the billing rewrite" color="cobalt" meta={12} metaLabel="open tasks" href="#ds-navitem" />
          </nav>
        </State>
      </Section>
    </>
  )
}
