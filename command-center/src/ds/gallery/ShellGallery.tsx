import { Section, State } from './parts'

type ShellState = 'wide' | 'narrow' | 'open'
const states: readonly ShellState[] = ['wide', 'narrow', 'open']

const label: Record<ShellState, string> = {
  wide: 'Wide: the sidebar on the left, the page in the padded main column, a banner above the content',
  narrow: 'Narrow, 360 px: a sticky top bar with the Menu button; the sidebar is behind it',
  open: 'Narrow with the menu open: the sidebar is an overlay under the top bar, over a scrim; Escape or a scrim click closes it',
}

/** The AppShell template. Each state is its own frame: the narrow layout is decided by the viewport width, which only a frame can change. */
export function ShellSection() {
  return (
    <Section id="ds-appshell" title="AppShell">
      {states.map((s) => (
        <State key={s} label={label[s]}>
          <iframe className={`ds-gallery__frame ds-gallery__frame--${s}`} title={`AppShell, ${s}`} src={`/__ds?shell=${s}`} />
        </State>
      ))}
    </Section>
  )
}
