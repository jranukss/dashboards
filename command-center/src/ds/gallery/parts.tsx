import type { ReactNode } from 'react'

/* The building blocks every /__ds gallery section uses. */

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
