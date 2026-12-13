# What happens to what we have

Decided by the designer 2026-12-13 from Q-077 C and Q-090 A. Nothing is deleted before the replacement ships; the old material becomes reference.

## 1. The CC design system (artifact `3TquFiAHpDG2xh7CQkQwSc`, `design/system/`, `command-center/src/ds/`)
| Part | Fate |
| --- | --- |
| Look (tokens, `cc.css`, `bundle.css`, Flight deck direction, Bricolage, Geist Mono, cobalt accent, CC icons) | **Retired as the source of the app's look.** Orca's tokens and `components/ui/*` replace it (`design-spec.md`, `component-map.md`). |
| Behaviour rules written in component READMEs (menu opens on the checked item, toast queue, grip Move menu, LiveDot pulse, docked cards, Segmented as radiogroup, disabled-with-reason) | **Kept.** They move into `component-map.md` "Keep" columns and into the tests of the new components. The READMEs stay readable as the behaviour reference. |
| Artifact `3TquFiAHpDG2xh7CQkQwSc` | **Frozen, not deleted, not republished.** Title gets "(retired look, 2026-12-13)" at the next publish; no new version is needed. |
| `design/system/project/` working copy | Stays in place until the last restyle ticket merges, then `git mv design/system design/archive/cc-system`. Moving it earlier would break the ticket files that cite its paths. |
| `command-center/src/ds/` (78 component files, 7.3k lines, `cc.css` 825 lines, `tokens.css` 200) | Replaced by `components/ui/*` (shadcn, Orca copies) plus our feature molecules. Tests `ds-tokens.test.ts` and `ds-layering.test.ts` are rewritten against the new folders and the "no raw colour" rule (`design-spec.md` §2). The gallery (`src/ds/gallery`, kept out of the build by `build-no-gallery.test.ts`) becomes a gallery of the new `ui/*` states, same rule. |
| New design-system artifact | **Not built.** The living source is the code (`components/ui/*` + gallery) and these docs; Orca is the upstream. A second drawn copy would drift from the real components. If Juan wants one, it is a screenshot sheet generated from the gallery. |

## 2. The mockup canvas (artifact `5XcwYBaVTSLELPgYRufTsV`, `design/canvas/project/`)
- All "Redesign" artboards and the "UI parts" sheets show the CC look. They become **layout and state reference only**: what is on the screen, in what order, in which states. The page "Redesign" gets a note on its first artboard: "Layout reference. Look: Orca (see handoff/orca-look)". Not republished now (no behaviour changed).
- **No new mockups are drawn for the Orca look.** Orca's components are the mockup. After the shell ticket and the first three screens land, Playwright screenshots of the real app (light, dark, 1280 and 360) replace the artboards as the visual reference, and `handoff/screens/*.md` link to them. This follows "copy Orca, do not design from scratch" and avoids drawing every screen twice.
- `design/canvas/project/ds/cc/` (the installed system copy) is not refreshed again.
- Exception: the tray images in `handoff/v2/tray/` and `design/tray/` are unchanged (TQ-019 C already follows Orca's tray).

## 3. The handoff files
| File | Fate |
| --- | --- |
| `handoff/README.md` | Gets a pointer to `orca-look/` as the first reading item (done in this run). |
| `handoff/design-spec.md`, `handoff/v2/design-spec.md` | Tokens, layers, icons, layout visuals, type: **superseded by `orca-look/design-spec.md`**. Still valid: focus and keyboard model, copy rules, motion rules for pulses and reduced motion, 360 behaviour. |
| `handoff/components.md`, `handoff/v2/components.md` | Props, states and accessibility contracts stay as **behaviour** requirements; the component names map through `component-map.md`. Not rewritten (they are the acceptance text for the new components). |
| `handoff/screens/*.md`, `handoff/v2/screens/*.md` | Components order, data, states, keyboard path, responsive behaviour, acceptance links: **valid**. Visual details (colours, radii, CC component names, artboard links) are superseded by `screen-map.md`. |
| `handoff/traceability.md`, `handoff/v2/traceability.md` | Valid; "component" columns read through `component-map.md`. |
| `handoff/open-items.md`, `handoff/v2/open-items.md` | Valid; items about CC tokens or the DS bundle are closed by this change (listed in `orca-look/open-items.md`). |
| Each superseded file | Gets a one-line banner at the top (added in this run for the six design/component/spec files). |

## 4. Existing v2 tickets (`plan/v2/epics/`), whose visuals are superseded
Grouped by what changes. Ticket titles and states are from `plan/v2/STATUS.md` (2026-12-13) and the file names under `epics/`; I did not re-read each ticket, so the tech lead confirms the group per ticket. Behaviour acceptance criteria and tests stay as regression; only the visual and the CC component code go.
| Ticket(s) | State | Effect |
| --- | --- | --- |
| T16.01 chat design-system port, T16.07 session molecules port, T16.08 cards port, T16.09 composer/header/log port, T16.10 menu radio and focus, T16.11 terminal/startup/attention port, T16.15 composer paused rows port | done | **Visual superseded entirely**: they ported CC components into `src/ds/`. Their code is replaced by Orca's chat components (chat parity) and `ui/*`; their ACs become the behaviour tests of the replacements. |
| T16.02 chat view, T16.03 permission and question cards, T16.16 to T16.22 session page behaviours, T16.23 toasts and notifications, T16.24 to T16.28 polish | done | Behaviour stays. Look replaced when chat parity brings in Orca's components. T16.22 (docked card footer pinned) and T16.26 (no sideways scroll) become regression tests. |
| T16.04 to T16.06, T16.12 to T16.14 (entry points, sessions on Home, lists) | done | Re-skinned by the restyle epic, no behaviour change. |
| T17.02 terminal pane, T17.04 switch Chat/Terminal | done | Pane chrome re-skinned; xterm and `term-*` colours stay. |
| T18.05 settings wording v2 | done | Rows stay; section layout per DQ-022. |
| T20.05, T20.16 helper startup pages (static HTML with `tokens.css` + `bundle.css` inlined) | done | Inline Orca's variables instead; the navigation guard and Try again stay. |
| **T20.15** sticky sidebar (blocked on TR-047) | blocked | **TR-047 answered: accepted (a).** Orca's shell has a full-height sidebar with a pinned footer; the nav scrolls inside it with the edge and scroll-into-view rule in `design-spec.md` §5. T20.15 is built inside the restyle's shell ticket; close T20.15 as "absorbed". |
| **T21.06** Settings → Accounts, **T21.07** project account picker, **T21.08** badges, **T21.13** usage UI | todo | Build directly on Orca's pieces (`settings/accounts/account-card.tsx`, `account-card-usage.tsx`, status bar usage chips); they must not start on `src/ds/`. TR-049 is answered: `accounts.md`. They wait only on the product owner's C-ACC copy. |
| T21.01 to T21.05, T21.12 | not visual | Unaffected. |
| T19.01 to T19.04, T20.17, T20.18, T14.x, T15.x, T13.05 (v1 release) | not visual | Unaffected. T19.04 docs must mention Orca's licence (ADR-019). |
| v1 tickets (E01 to E13) | done | Their screens are re-skinned by the restyle; the e2e specs keep their behaviour assertions. |
| Chat parity items (CP-01 to CP-87, tickets to be cut) | not cut | Already "Orca's look" (Q-077 C); this handoff only adds the shared kit and tokens they all import, so the kit ticket comes before them. |

## 5. Tests that name the old look
Of 79 e2e specs, 60 mention `cc-` classes or `data-cc` attributes (grep, 2026-12-13). They are rewritten to role and accessible-name queries (the 1,728 `getByRole` calls already there show the habit), so a look change stops breaking them. Unit tests for the 78 DS components are replaced by tests of `ui/*` states and of the feature molecules.

## 6. Product files that name the old look
`product/` screens and components say "CC design system" and point at redesign mockups. The product owner already carries the rule in `v2/changes-to-v1.md` (last row). CR-V2-11 asks them to point the "designer's handoff" at `handoff/orca-look/` once it exists.

## 7. Title bar (DQ-024 = B)
The 36 px title bar changes the shell, the whole-window pages, the drawer offsets and test measurements; see `title-bar.md`. T14.02 (Electron shell, done) and T20.05/T20.16 (helper pages, done) get follow-up work, and T20.15 absorbs the `100dvh` rule.
