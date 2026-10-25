import { useState, type ReactNode } from 'react'
import { Button } from '../atoms/Button'
import { DateInput } from '../atoms/DateInput'
import { Select } from '../atoms/Select'
import { Skeleton } from '../atoms/Skeleton'
import { Swatch } from '../atoms/Swatch'
import { TextArea } from '../atoms/TextArea'
import { TextInput } from '../atoms/TextInput'
import { projectColors, type ProjectColor } from '../model'
import { Section, State } from './parts'

/** A visible label above the control, plus its hint or error: a stand-in for Field (T03.04). */
function Labelled({ id, label, note, error, children }: { id: string; label: string; note?: string; error?: boolean; children: ReactNode }) {
  return (
    <div className="ds-gallery__field">
      <label htmlFor={id} className="caption ds-gallery__label">{label}</label>
      {children}
      {note ? <span id={`${id}-note`} className={error ? 'small ds-gallery__danger' : 'small ds-gallery__muted'}>{note}</span> : null}
    </div>
  )
}

const longDetails = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of the task details.`).join('\n')
const moveTo = [
  { value: 'pending', label: 'Pending' },
  { value: 'progress', label: 'In progress' },
  { value: 'waiting', label: 'Waiting for you' },
  { value: 'review', label: 'Review' },
  { value: 'done', label: 'Done' },
]
const none = () => {}

/** The T03.03 atoms: TextInput, TextArea, Select, Swatch, DateInput, Skeleton. */
export function InputAtomsGallery() {
  const [colour, setColour] = useState<ProjectColor>('teal')
  const [due, setDue] = useState('2026-10-23')
  const [shimmerKey, setShimmerKey] = useState(0)

  return (
    <>
      <Section id="ds-textinput" title="TextInput">
        <State label="Default, a placeholder example and a hint (hover and focus: point at or Tab to it)">
          <Labelled id="ds-ti-default" label="Title" note="Up to 200 characters.">
            <TextInput id="ds-ti-default" placeholder="Fix the login redirect" maxLength={200} aria-describedby="ds-ti-default-note" />
          </Labelled>
        </State>
        <State label="Invalid (danger border, aria-invalid, the error linked)">
          <Labelled id="ds-ti-invalid" label="Project name" note="Give the project a name." error>
            <TextInput id="ds-ti-invalid" invalid aria-describedby="ds-ti-invalid-note" />
          </Labelled>
        </State>
        <State label="Disabled; read-only (archived)">
          <Labelled id="ds-ti-disabled" label="Folder">
            <TextInput id="ds-ti-disabled" disabled defaultValue="C:\code\acme-portal" />
          </Labelled>
          <Labelled id="ds-ti-readonly" label="Name (archived)">
            <TextInput id="ds-ti-readonly" readOnly defaultValue="Playground" />
          </Labelled>
        </State>
        <State label="Overflow (the text scrolls inside)">
          <Labelled id="ds-ti-overflow" label="Folder path">
            <TextInput id="ds-ti-overflow" defaultValue="C:\Users\Juan Ramirez\Documents\clients\acme\portal\packages\web\src" />
          </Labelled>
        </State>
      </Section>

      <Section id="ds-textarea" title="TextArea">
        <State label="Default (hover and focus: point at or Tab to it)">
          <Labelled id="ds-ta-default" label="Details">
            <TextArea id="ds-ta-default" placeholder="What should Claude do, and how will you know it worked?" />
          </Labelled>
        </State>
        <State label="Mono (the CLAUDE.md editor); invalid">
          <Labelled id="ds-ta-mono" label="CLAUDE.md">
            <TextArea id="ds-ta-mono" className="mono" defaultValue={'# Acme portal\n\nRun npm test before you commit.'} />
          </Labelled>
          <Labelled id="ds-ta-invalid" label="Instructions" note="Write the instructions first." error>
            <TextArea id="ds-ta-invalid" invalid aria-describedby="ds-ta-invalid-note" />
          </Labelled>
        </State>
        <State label="Disabled; read-only (archived)">
          <Labelled id="ds-ta-disabled" label="Reply">
            <TextArea id="ds-ta-disabled" disabled placeholder="Write a message" />
          </Labelled>
          <Labelled id="ds-ta-readonly" label="Details (archived)">
            <TextArea id="ds-ta-readonly" readOnly defaultValue="Shipped in March." />
          </Labelled>
        </State>
        <State label="Overflow: 40 lines scroll inside">
          <Labelled id="ds-ta-overflow" label="Long details">
            <TextArea id="ds-ta-overflow" rows={4} defaultValue={longDetails} />
          </Labelled>
        </State>
      </Section>

      <Section id="ds-select" title="Select">
        <State label="Default (hover and focus: point at or Tab to it)">
          <Labelled id="ds-sel-default" label="Move to">
            <Select id="ds-sel-default" options={moveTo} defaultValue="progress" />
          </Labelled>
        </State>
        <State label="Invalid; disabled">
          <Labelled id="ds-sel-invalid" label="Client" note="Pick a client." error>
            <Select id="ds-sel-invalid" invalid aria-describedby="ds-sel-invalid-note" options={['Choose a client', 'Acme', 'Globex']} />
          </Labelled>
          <Labelled id="ds-sel-disabled" label="Terminal">
            <Select id="ds-sel-disabled" disabled options={['Windows Terminal', 'PowerShell']} />
          </Labelled>
        </State>
        <State label="Read-only (archived views): readable and focusable, no arrow, changes blocked; a disabled Select is skipped by Tab">
          <Labelled id="ds-sel-readonly" label="Project (archived)">
            <Select id="ds-sel-readonly" readOnly defaultValue="Acme" options={['Acme', 'Globex']} />
          </Labelled>
        </State>
        <State label="Long option text in a narrow column">
          <div className="ds-gallery__narrow">
            <Labelled id="ds-sel-long" label="Project">
              <Select id="ds-sel-long" options={['Acme customer portal: single sign-on and the billing rewrite', 'Globex']} />
            </Labelled>
          </div>
        </State>
      </Section>

      <Section id="ds-swatch" title="Swatch">
        <State label={`Six colours in a radiogroup; the selected one shows a ring and a check · selected: ${colour}`}>
          <div role="radiogroup" aria-label="Color" className="ds-gallery__specimen">
            {projectColors.map((c) => (
              <Swatch key={c} color={c} selected={colour === c} onClick={() => setColour(c)} />
            ))}
          </div>
        </State>
        <State label="Disabled (archived project), selected and not">
          <div role="radiogroup" aria-label="Color (archived)" className="ds-gallery__specimen">
            <Swatch color="violet" selected disabled />
            <Swatch color="green" disabled />
          </div>
        </State>
      </Section>

      <Section id="ds-dateinput" title="DateInput">
        <State label={`With a date; Clear empties it · value: ${due || 'none'}`}>
          <Labelled id="ds-date-set" label="Due">
            <DateInput id="ds-date-set" value={due} onChange={(e) => setDue(e.target.value)} onClear={() => setDue('')} />
          </Labelled>
        </State>
        <State label="Empty (Clear disabled)">
          <Labelled id="ds-date-empty" label="Due date">
            <DateInput id="ds-date-empty" value="" onChange={none} onClear={none} />
          </Labelled>
        </State>
        <State label="Disabled (archived); invalid">
          <Labelled id="ds-date-disabled" label="Due (archived)">
            <DateInput id="ds-date-disabled" value="2026-09-30" onChange={none} onClear={none} disabled />
          </Labelled>
          <Labelled id="ds-date-invalid" label="Due (invalid)" note="Enter a whole date." error>
            <DateInput id="ds-date-invalid" invalid aria-describedby="ds-date-invalid-note" onClear={none} />
          </Labelled>
        </State>
      </Section>

      <Section id="ds-skeleton" title="Skeleton">
        <State label="Shimmer: 3 × 1.6 s, then static (never under reduced motion); the region around it is aria-busy">
          <div key={shimmerKey} role="region" aria-label="Loading tasks" aria-busy="true" className="ds-gallery__skel" data-testid="ds-skeleton-shimmer">
            <Skeleton />
            <Skeleton lines={3} height={14} />
            <Skeleton width="40%" height={10} />
          </div>
          <Button size="sm" icon="refresh" onClick={() => setShimmerKey((k) => k + 1)}>Replay shimmer</Button>
        </State>
        <State label="Sizes: a 56 × 32 stat number, a 6 px bar">
          <div role="region" aria-label="Loading counts" aria-busy="true" className="ds-gallery__skel">
            <Skeleton width={56} height={32} />
            <Skeleton height={6} />
          </div>
        </State>
      </Section>
    </>
  )
}
