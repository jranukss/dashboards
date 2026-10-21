import { useState, type ReactNode } from 'react'
import { Button } from '../atoms/Button'
import { ColorDot } from '../atoms/ColorDot'
import { Icon } from '../atoms/Icon'
import { IconButton } from '../atoms/IconButton'
import { Kbd } from '../atoms/Kbd'
import { LiveDot } from '../atoms/LiveDot'
import { StatusBadge } from '../atoms/StatusBadge'
import { Tag } from '../atoms/Tag'
import { icons } from '../icons'
import { projectColors, STATUSES } from '../model'

/** One component's section: a heading and its states, each with a caption. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="ds-gallery__component">
      <h2 id={`${id}-title`} className="title">{title}</h2>
      {children}
    </section>
  )
}

export function State({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ds-gallery__state">
      <span className="caption ds-gallery__label">{label}</span>
      <div className="ds-gallery__specimen">{children}</div>
    </div>
  )
}

const variants = ['primary', 'secondary', 'ghost', 'danger'] as const
const sizes = ['sm', 'md', 'lg'] as const

export function AtomsGallery() {
  const [clicks, setClicks] = useState(0)
  const [pulseKey, setPulseKey] = useState(0)

  return (
    <>
      <Section id="ds-icon" title="Icon">
        <State label="All 32 icons, 16 px, decorative">
          <ul className="ds-gallery__icons">
            {icons.map((name) => (
              <li key={name}>
                <Icon name={name} />
                <code className="mono-xs">{name}</code>
              </li>
            ))}
          </ul>
        </State>
        <State label="Sizes 12, 16, 18">
          <Icon name="spark" size={12} />
          <Icon name="spark" />
          <Icon name="spark" size={18} />
        </State>
        <State label="With label (role img, named Overdue)">
          <span className="ds-gallery__danger">
            <Icon name="alert" label="Overdue" />
          </span>
        </State>
      </Section>

      <Section id="ds-button" title="Button">
        {variants.map((variant) => (
          <State key={variant} label={`${variant}: sm, md, lg`}>
            {sizes.map((size) => (
              <Button key={size} variant={variant} size={size}>
                {variant === 'danger' ? 'Delete task' : `Button ${size}`}
              </Button>
            ))}
          </State>
        ))}
        <State label="Icon before, icon after, link (href)">
          <Button variant="primary" icon="play">Start in Claude</Button>
          <Button icon="plus">Add task</Button>
          <Button href="#ds-button" iconAfter="external">Open in Claude</Button>
        </State>
        <State label="Disabled, with the reason beside it">
          <Button variant="primary" disabled aria-describedby="ds-button-reason">Start in Claude</Button>
          <span id="ds-button-reason" className="small ds-gallery__muted">This project&apos;s folder isn&apos;t on this machine any more.</span>
        </State>
        <State label={`Loading (aria-busy, clicks ignored) · clicks counted: ${clicks}`}>
          <Button variant="primary" icon="play" loading onClick={() => setClicks((c) => c + 1)}>Start in Claude</Button>
          <Button size="sm" loading onClick={() => setClicks((c) => c + 1)}>Respond</Button>
        </State>
        <State label="Danger in a dialog footer (filled)">
          <div className="cc-dialog__foot ds-gallery__foot">
            <Button>Cancel</Button>
            <Button variant="danger" icon="trash">Delete project</Button>
          </div>
        </State>
        <State label="Hover, focus and active: point at, Tab to or press any button above">
          <Button variant="secondary">Try me</Button>
        </State>
      </Section>

      <Section id="ds-iconbutton" title="IconButton">
        <State label="secondary and ghost, md (44 px)">
          <IconButton icon="close" label="Close" />
          <IconButton icon="refresh" label="Refresh calendar" variant="ghost" />
        </State>
        <State label="sm (32 px, rows only)">
          <IconButton icon="pen" label="Edit note" size="sm" />
          <IconButton icon="dots" label="More actions" size="sm" variant="ghost" />
        </State>
        <State label="Disabled">
          <IconButton icon="trash" label="Delete" disabled />
        </State>
        <State label="Loading (icon spins, aria-busy)">
          <IconButton icon="refresh" label="Refresh calendar" loading />
        </State>
      </Section>

      <Section id="ds-statusbadge" title="StatusBadge">
        <State label="Five statuses">
          {STATUSES.map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
        </State>
      </Section>

      <Section id="ds-tag" title="Tag">
        <State label="neutral, claude, outline mono, accent">
          <Tag>General task</Tag>
          <Tag tone="claude">Claude</Tag>
          <Tag tone="outline" mono>CLAUDE.md</Tag>
          <Tag tone="accent" icon="calendar">Due Tuesday · in 3 days</Tag>
        </State>
        <State label="Overflow (ellipsis, full text in title)">
          <div className="ds-gallery__narrow">
            <Tag tone="outline" mono title="docs/architecture/decisions/CLAUDE.md">docs/architecture/decisions/CLAUDE.md</Tag>
          </div>
        </State>
      </Section>

      <Section id="ds-colordot" title="ColorDot">
        <State label="Six project colours">
          {projectColors.map((c) => (
            <span key={c} className="ds-gallery__pair">
              <ColorDot color={c} />
              <span className="small">{c}</span>
            </span>
          ))}
        </State>
        <State label="Faded (archived) and sizes 8, 10, 12">
          <span className="ds-gallery__pair">
            <ColorDot color="violet" faded />
            <span className="small">Playground (archived)</span>
          </span>
          <ColorDot color="teal" size={8} />
          <ColorDot color="teal" />
          <ColorDot color="teal" size={12} />
        </State>
      </Section>

      <Section id="ds-livedot" title="LiveDot">
        <State label="Steady with ring: progress, waiting">
          <span className="ds-gallery__pair">
            <LiveDot />
            <span className="small">Claude is working</span>
          </span>
          <span className="ds-gallery__pair">
            <LiveDot tone="waiting" />
            <span className="small">Asked 4 min ago</span>
          </span>
        </State>
        <State label="Pulse: 3 × 1.6 s, then steady (never under reduced motion)">
          <span className="ds-gallery__pair" key={pulseKey} data-testid="ds-livedot-pulse">
            <LiveDot pulse />
            <LiveDot tone="waiting" pulse />
            <span className="small">A state changed while the page was open</span>
          </span>
          <Button size="sm" icon="refresh" onClick={() => setPulseKey((k) => k + 1)}>Replay pulse</Button>
        </State>
      </Section>

      <Section id="ds-kbd" title="Kbd">
        <State label="Keys">
          <Kbd>Ctrl K</Kbd>
          <Kbd>Esc</Kbd>
          <Kbd>Enter</Kbd>
          <Kbd>Ctrl S</Kbd>
        </State>
      </Section>
    </>
  )
}
