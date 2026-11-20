import { useState } from 'react'
import { useTheme, type ThemeSetting } from '../theme'
import { AtomsGallery } from './AtomsGallery'
import { BoardGallery } from './BoardGallery'
import { CardMoleculesGallery } from './CardMoleculesGallery'
import { DisplayMoleculesGallery } from './DisplayMoleculesGallery'
import { InputAtomsGallery } from './InputAtomsGallery'
import { MoleculesGallery } from './MoleculesGallery'
import { OrganismsGallery } from './OrganismsGallery'
import { OverlaysGallery } from './OverlaysGallery'
import { PanelsGallery } from './PanelsGallery'
import { ClaudeCardsGallery } from './ClaudeCardsGallery'
import { SessionFrameGallery } from './SessionFrameGallery'
import { ConversationPartsGallery } from './ConversationPartsGallery'
import { SessionAtomsGallery } from './SessionAtomsGallery'
import { ShellSection } from './ShellGallery'
import { StartupNoticeGallery, TerminalGallery } from './TerminalGallery'
import { ToastQueueGallery } from './ToastQueueGallery'
import './gallery.css'

/**
 * Dev-only gallery at /__ds (ADR-004): the CC tokens now, every component in its states as they
 * are ported (T03.02 onward). main.tsx loads it only in dev, so it never reaches the build.
 */

const colours = {
  Surfaces: ['bg', 'surface', 'surface-2', 'lane', 'overlay', 'scrim', 'line', 'line-control'],
  Text: ['ink', 'ink-2', 'muted'],
  Accent: ['accent', 'accent-hover', 'on-accent', 'accent-soft', 'accent-ink', 'focus'],
  Status: ['pending', 'progress', 'waiting', 'review', 'done'].flatMap((s) => [`status-${s}`, `status-${s}-soft`, `status-${s}-ink`]),
  Other: ['danger', 'danger-soft', 'on-danger', 'claude', 'on-claude'],
  Projects: ['cobalt', 'violet', 'green', 'amber', 'rose', 'teal'].map((p) => `project-${p}`),
}

const typeStyles = [
  ['display-xl', 'Display XL', 'Bricolage Grotesque'],
  ['display', 'Display', 'Bricolage Grotesque'],
  ['title', 'Title', 'Bricolage Grotesque'],
  ['stat', '128', 'Bricolage Grotesque'],
  ['heading', 'Heading', 'Geist'],
  ['body', 'Body text for paragraphs and controls.', 'Geist'],
  ['body-strong', 'Body strong', 'Geist'],
  ['small', 'Small text for meta lines.', 'Geist'],
  ['caption', 'Caption', 'Geist'],
  ['overline', 'Overline', 'Geist'],
  ['mono', 'cc-store.json · 14:30', 'Geist Mono'],
  ['mono-sm', 'mono-sm 12', 'Geist Mono'],
  ['mono-xs', 'mono-xs 11', 'Geist Mono'],
] as const

const spaces = ['0-5', '1', '1-5', '2', '2-5', '3', '4', '5', '6', '8', '10', '14']
const radii = ['xs', 'mark-sm', 'sm', 'control', 'mark', 'md', 'bubble', 'lg', 'xl', 'full']
const shadows = ['card', 'raised', 'overlay']
const themes: ThemeSetting[] = ['system', 'light', 'dark']
const themeLabels: Record<ThemeSetting, string> = { system: 'System', light: 'Light', dark: 'Dark' }

export default function Gallery() {
  const [theme, setTheme] = useState<ThemeSetting>('system')
  useTheme(theme)

  return (
    <div className="cc-root ds-gallery">
      <header className="ds-gallery__head">
        <h1 className="display">Design system</h1>
        <fieldset className="ds-gallery__theme">
          <legend className="caption">Theme</legend>
          {themes.map((t) => (
            <label key={t} className="body">
              <input type="radio" name="theme" value={t} checked={theme === t} onChange={() => setTheme(t)} />
              {themeLabels[t]}
            </label>
          ))}
        </fieldset>
      </header>

      <main className="ds-gallery__main">
        <section aria-labelledby="ds-colour">
          <h2 id="ds-colour" className="title">Colour</h2>
          {Object.entries(colours).map(([group, names]) => (
            <div key={group} className="ds-gallery__group">
              <h3 className="heading">{group}</h3>
              <ul className="ds-gallery__grid">
                {names.map((n) => (
                  <li key={n} className="ds-gallery__swatch">
                    <span className="ds-gallery__chip" style={{ background: `var(--${n})` }} />
                    <code className="mono-sm">--{n}</code>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section aria-labelledby="ds-type">
          <h2 id="ds-type" className="title">Type</h2>
          <ul className="ds-gallery__list">
            {typeStyles.map(([cls, sample, family]) => (
              <li key={cls} className="ds-gallery__type">
                <span className={cls} data-font={family}>{sample}</span>
                <code className="mono-sm">.{cls} · {family}</code>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="ds-space">
          <h2 id="ds-space" className="title">Space</h2>
          <ul className="ds-gallery__list">
            {spaces.map((s) => (
              <li key={s} className="ds-gallery__row">
                <code className="mono-sm">--space-{s}</code>
                <span className="ds-gallery__bar" style={{ width: `var(--space-${s})` }} />
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="ds-radius">
          <h2 id="ds-radius" className="title">Radius</h2>
          <ul className="ds-gallery__grid">
            {radii.map((r) => (
              <li key={r} className="ds-gallery__swatch">
                <span className="ds-gallery__chip ds-gallery__chip--radius" style={{ borderRadius: `var(--radius-${r})` }} />
                <code className="mono-sm">--radius-{r}</code>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="ds-shadow">
          <h2 id="ds-shadow" className="title">Shadow</h2>
          <ul className="ds-gallery__grid">
            {shadows.map((s) => (
              <li key={s} className="ds-gallery__swatch">
                <span className="ds-gallery__chip ds-gallery__chip--shadow" style={{ boxShadow: `var(--shadow-${s})` }} />
                <code className="mono-sm">--shadow-{s}</code>
              </li>
            ))}
          </ul>
        </section>

        <AtomsGallery />
        <InputAtomsGallery />
        <MoleculesGallery />
        <DisplayMoleculesGallery />
        <CardMoleculesGallery />
        <OrganismsGallery />
        <BoardGallery />
        <PanelsGallery />
        <OverlaysGallery />
        <ToastQueueGallery />
        <ShellSection />
        <SessionAtomsGallery />
        <ClaudeCardsGallery />
        <SessionFrameGallery />
        <ConversationPartsGallery />
        <TerminalGallery />
        <StartupNoticeGallery />
      </main>
    </div>
  )
}
