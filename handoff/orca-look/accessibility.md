# Accessibility check of Orca's tokens and components

Floor: WCAG 2.2 AA, 44 px targets on touch, reduced motion honoured, 320 CSS px reflow (our window floor is 360). Method: contrast ratios calculated from Orca's token values in `main.css` (script in the designer's scratchpad, WCAG relative luminance, alpha composited on the stated ground); classes read in `components/ui/*`; nothing rendered in a browser, no axe, no screen reader. T-level acceptance must run axe per state (as v2 open risk 9 already says). Severity is Nielsen's 0-4. Findings continue the numbering of `design/review/findings.md` (F-137 up).

## Passes (no change needed)
| Pair | Light | Dark |
| --- | --- | --- |
| `foreground` on `background` | 19.8 | 17.4 |
| `muted-foreground` on `background` / `card` | 5.5 / 5.0 (on `#f5f5f5`) | 8.7 / 7.9 |
| `muted-foreground` on `accent` (hover/selected) | 4.56 on `#eaeaea` | 4.57 on `#404040` (thin margin, F-143) |
| `primary-foreground` on `primary` | 17.2 | 14.2 |
| White on `destructive` button | 4.87 | 6.43 (`destructive/60`) |
| `destructive` text on `background` | 4.87 | 6.89 |
| `agent-question-text` on `background` | 5.18 | 11.7 |
| `agent-working-text` on `background` | 5.02 | 12.9 |
| `status-warning-text` (Full access) on `background` | 5.24 | 9.35 on `#171717` |
| Lane tones (blue-600, violet-600, emerald-700, amber-700) on their 4% tint | 4.9, 5.4, 5.2, 4.75 | 300/200 shades 10.7 to 15.9 |
| Tab inactive text (`foreground/60`) | 5.25 | 6.53 |
| Chat body text at the Softer end of Contrast | about 6.0 | about 5.9 |
| Dark `ring` `#737373` on `background` / `card` / sidebar frame | n/a | 4.18 / 3.78 / 3.03 |
| `split-divider` on `card` | 3.60 | 3.71 |
| Orca's `pointer-coarse:size-11` on composer buttons | precedent for 44 px | |
| Radix Dialog, Sheet, Menu, Popover, Select, Tabs, Radio, Switch, Checkbox | focus trap, Escape, arrow keys, roles, `aria-checked`/`aria-expanded` provided | |
| Native `type="date"` (kept) | keyboard typing works | |

## Findings
| ID | Where | Criterion | Sev | Failure (Orca as shipped) | Orca-faithful fix | Status |
| --- | --- | --- | --- | --- | --- | --- |
| F-137 | Every `ui/*` control: `focus-visible:ring-[3px] ring-ring/50`, `border-ring`; light `--ring #a1a1a1` | 2.4.7, 1.4.11 | 3 | Light ring is 2.58:1 on white (2.37 on `#f5f5f5`); the 50% ring that is actually painted is 1.54:1 light and 1.88:1 dark. A keyboard user cannot see where focus is on light. | Light `--ring: #6b6b6b` (5.3:1). In our copies of `ui/*` replace `ring-ring/50` with `ring-ring` (Orca's own `insetFocusRingClasses` already uses full `ring-ring`). Dark token stays. | fixed in spec (`design-spec.md` §2) |
| F-138 | `input.tsx`, `textarea.tsx`, `select.tsx`, `checkbox.tsx`, `radio-group.tsx`: `border-input` | 1.4.11 | 3 | Edge of a text field is `#e5e5e5` (1.26:1) light, `white/15` (1.48 to 1.58:1) dark. The field's boundary is the only cue that it is a field. | New `--control-border` (light `#808080`, dark `#7a7a7a`), used instead of `--input` on those controls. Precedent: Orca's `--split-divider` and `Button outline-strong`. | fixed in spec |
| F-139 | `switch.tsx` unchecked track `bg-muted-foreground/30` | 1.4.11 | 3 | 1.51:1 light, 1.77:1 dark; the off state is nearly invisible. | Add `border border-control-border` to the unchecked track (`data-[state=unchecked]`); checked track `bg-foreground` already 19.8:1. Do not use the `compact` size (14 px high). | fixed in spec |
| F-140 | `checkbox.tsx` 16 px (`size-3` for `sm`), `switch.tsx` 36x20 | 2.5.8 | 2 | Targets under 24 px with no spacing exemption. | Checkbox, radio and switch are always inside a `Label` row that is the target (full row, min height 32 px, `pointer-coarse:min-h-11`); standalone ones get `after:absolute after:-inset-1.5` so the hit area is at least 28 px, 44 px on coarse. | fixed in spec |
| F-141 | Orca tokens `--workspace-status-progress #d4a300`, `--workspace-status-done #c7a594`; lane swatch `bg-<c>-500` | 1.4.11, 1.4.1 | 3 (colour picker) / 2 (status) | 2.3:1 light for those two tokens; `-500` swatches are 2.2 (amber), 2.5 (emerald), 2.8 (sky) light. The project colour swatch is information carried by colour. | Use the lane tone classes with icon and word for status; draw project marks and swatches `-600` light / `-400` dark (3.2:1 to 5.7:1); selected swatch also shows a check. | fixed in spec |
| F-142 | `--agent-working` yellow-500 for thin glyphs | 1.4.11 | 2 | 1.92:1 on white. | Use `--agent-working-text` (amber-700, 5.0:1) for the glyph on light, as Orca's own comment says. | fixed in spec |
| F-143 | `muted-foreground` text on `accent` rows | 1.4.3 | 1 | 4.56:1 and 4.57:1: passes by 0.06. | Rule: no lighter or darker hover/selected surface than `accent` under muted text; no `text-3xs` there. Guard in the token test. | noted |
| F-144 | `text-3xs` (10 px), `text-2xs` (11 px) | 1.4.4, 1.4.12 (readability, no minimum size in WCAG) | 2 | 10 px text used for hints is hard to read for the one daily user. | Floor: 11 px (`text-2xs`) for any text Juan reads; `text-3xs` only for decoration. Zoom setting (§ settings) covers 200%. | fixed in spec |
| F-145 | `NativeChatDictationButton.tsx` Hold mode: `onClick` undefined, pointer events only | 2.1.1, 4.1.3 | 3 | In Hold mode the mic button cannot be operated from the keyboard; recording state is shown by icon only. | Space/Enter keydown starts, keyup stops (ignore repeats); text state in a `role="status"` region; Toggle mode and the shortcut stay. | fixed in spec |
| F-146 | `button.tsx` default 36, `sm` 32, `xs` 24, `icon` 36; `tabs.tsx` 28 / 24; `NoticeCloseButton` 24 | 2.5.8 (pass), house rule 44 | 2 | All pass 2.5.8 (24 px), none reaches 44. | `pointer-coarse:min-h-11 pointer-coarse:min-w-11` on each size (Orca's own `pointer-coarse:size-11` precedent); mouse sizes stay 36/32. Tabs and segmented get 44 px on coarse. Toast close button 44 px on coarse and visible on focus. | fixed in spec |
| F-147 | Orca board `workspace-board/drag/*` (pointer and native HTML5 drag), `WorkspaceKanbanCard.tsx` (no `onKeyDown`, no `role`) | 2.1.1, 2.5.7 | 3 | Adopting Orca's board would remove keyboard and touch moves, the regression Juan ruled out. | Do **not** copy the drag hooks. Keep dnd-kit with the keyboard sensor, grip Move menu, announcements and drop target. Orca supplies only look. Reuse `WorktreeStatusMenuItems.tsx` as the pattern for the "Move to ‹status›" items. | fixed in spec |
| F-148 | Orca CSS: `tw-animate-css` on dialog, sheet, menu, tooltip; `animate-spin`; `text-shimmer`; only 19 files guard `prefers-reduced-motion`; its own "Reduce visual effects" is manual | 2.3.3 (AAA, house rule), 2.2.2 | 2 | Most motion ignores the OS setting. | Global `prefers-reduced-motion: reduce` rule (design-spec §6), spinners become static glyph plus word, OS preference turns Reduce visual effects on by default. | fixed in spec |
| F-149 | `sheet.tsx` `w-3/4 sm:max-w-[560px]`; `SettingsSidebar` `w-64`; `Button` `whitespace-nowrap` | 1.4.10 | 3 | At 360 px a drawer is 270 px wide; a fixed 256 px settings list leaves 104 px for content; long labels ("Don't continue at 10:15 PM") overflow `xs` buttons. Orca has no 360 layout. | Drawer `max-sm:w-full`; Settings list becomes a Sheet under 768 px; buttons in cards and docked cards use `whitespace-normal text-left h-auto min-h-8`; dialogs already `max-w-[calc(100%-2rem)]`. Rendered check at 360 and 320 is a QA step. | fixed in spec, QA to verify |
| F-150 | `sonner.tsx` toasts | 4.1.3, 2.2.1 | 2 | Region is polite; an error or a "Claude needs an answer" toast is not announced assertively; sonner pauses on hover only. | Waiting-for-you and error toasts via `toast.custom` with `role="alert"`; action toasts `duration: Infinity` (DQ-003); keep v1's keyboard route to a toast's action (Toast README). | fixed in spec |
| F-151 | `workspace-board/viewport/workspace-kanban-virtual-lane-layout.ts` | 2.1.1, 4.1.2 | 2 | Virtualised lanes remove off-screen cards from keyboard drag and the accessibility tree. | Our lanes are not virtualised (Done is capped to 7 days). | fixed in spec |
| F-152 | Orca "Approve for me" vs our "Auto" | Heuristic 4 (one term per concept) | 1 | Two names for one mode. | "Auto" everywhere (Q-089 A, C-… settled). | fixed in spec |

Counts: 16 findings (F-137 to F-152): 0 catastrophic, 7 major (severity 3), 7 minor (2), 2 cosmetic (1). All 16 resolved in the spec; F-149 needs a rendered 360/320 check in QA.

## Touch targets, summary
Mouse (`pointer: fine`): Orca's sizes, all at or above 24 px (WCAG 2.5.8), buttons 32 to 36. Touch (`pointer: coarse`): 44 px minimum for buttons, icon buttons, tabs, segmented items, menu items, checkbox/radio/switch rows, toast close, composer controls. The old v1 rule ("32 px only inside rows, desktop pointer") is the same policy.

## Reduced motion, summary
Global CSS rule; no pulse; no shimmer; no count tween; no spinner rotation; sheet and dialog appear without slide or zoom; sonner fades off; chat paced reveal off (CP-03); auto-scroll to the end uses `behavior: "auto"`.

## 360 px and 320 px, summary
No horizontal scrolling except the board lanes (2D data, accepted in v1) and code blocks and tables inside chat messages (Orca scrolls them inside their own box, `overflow-x-auto`). Home one column, drawer and dialogs full width, Settings list in a Sheet, sidebar in a Sheet, chat text and composer wrap, composer pills collapse to icon-only (Orca `iconOnly`). Orca does not ship these at 360; they are our rules from v1 reapplied, so QA needs a screenshot at 360 and 320 per screen.

## Keyboard and names (unchanged from v1, listed so the swap does not drop them)
Skip link, one `h1` per page, landmarks, `aria-current="page"` on the active nav item, every icon button named, `aria-describedby` on fields, `role="alert"` on field errors, menu opens on the checked item, Escape returns focus to the trigger, docked chat cards keep focus rules (focus the default answer, Escape folds and never denies), Ctrl+] and Ctrl+[ between session areas.
