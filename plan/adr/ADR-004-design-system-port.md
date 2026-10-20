# ADR-004 · Port the CC design system to typed TSX; keep its CSS; Tailwind only for layout glue
Status: accepted · 2026-10-19 · Expertise: frontend, design systems

## Context
- The handoff design system (`design/system/project/`, version `1792460871-f248`, matching the published artifact) is a plain JS IIFE on `window.React` 18.
- It comes with `bundle.css` (40 KB), `tokens.css`, `tokens.json` and the props in `index.d.ts`, and has 44 components in 4 layers.
- The app is React 19 + Tailwind v4.
- Handoff F-078 lists raw px values to map to tokens.

## Decision
- **Components:** port each component one to one into `src/ds/<layer>/<Name>.tsx`, with exports typed from `index.d.ts`.
  - Class names and DOM structure stay the same, so `bundle.css` keeps working and screenshots stay comparable with the canvas.
  - Behaviour (roving tabindex, Combobox, Menu, Toast) is ported, not rewritten.
- **CSS:** `tokens.css` and `bundle.css` become `src/ds/styles/tokens.css` and `src/ds/styles/cc.css`.
  - Raw px values are mapped to existing or new tokens while porting (F-078). Every new token is added to `tokens.css` and listed in the ticket's evidence.
  - The Google Fonts `@import` is replaced by `@fontsource-variable/bricolage-grotesque`, `@fontsource-variable/geist` and `@fontsource-variable/geist-mono`.
- **Tailwind v4** stays for page-level layout only (grid, flex, gap), with `@theme` mapped to the CC tokens. DS components contain no Tailwind classes.
- **Gallery:** a dev-only `/__ds` route renders every component in its states, in light and dark, for screenshot checks.

## Options considered
- **Load `bundle.js` as is.** It is untyped, needs a global React 18 next to React 19, and every fix would happen in a vendored file.
- **Rewrite the components with Tailwind classes.** It loses parity with the design system, costs more, and risks the accessibility details the designer already checked.

## Consequences
- Design system updates arrive as diffs to port by hand. The design system is versioned in `handoff/README.md`, and each port ticket records the version it followed.
- About 7 port tickets. Pages compose only `src/ds` components.
