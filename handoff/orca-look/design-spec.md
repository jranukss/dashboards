# Orca look: design spec

Written 2026-12-13 for Q-077 C and Q-090 A. Juan's rule: copy Orca's ways, do not design from scratch. Every value below is Orca's (commit 521097c8, `src/renderer/src/assets/main.css` and `components/ui/`) unless a row says **our delta**. Each delta exists only because a WCAG 2.2 AA check failed (see `accessibility.md`) or because our model needs it.

## 1. Stack the look is built on
| Piece | Orca | Source |
| --- | --- | --- |
| Components | shadcn "new-york-v4" on `radix-ui` 1.6, `class-variance-authority`, `tailwind-merge` (`cn` in `@/lib/class-names`) | `components.json`, `components/ui/*` |
| CSS | Tailwind 4 (`@import 'tailwindcss'`, `tw-animate-css`, `@theme`, `@theme inline`, `@custom-variant dark`) | `assets/main.css` lines 1-120 |
| Icons | lucide-react, 16 px default (`size-4`), 14 px in menus and pills (`size-3.5`) | all of `components/` |
| Type | Geist (UI), system monospace stack (code), no display face | `--font-sans`, `--font-mono` |
| Toasts | sonner, bottom right | `components/ui/sonner.tsx` |
| Theme | class on the root: `.dark` (no class = light); `System / Light / Dark` setting; `@custom-variant dark (&:is(.dark *))` | `main.css` line 28 |

We already have Tailwind 4 and `@dnd-kit/core`. Not yet installed: radix-ui, lucide-react, cva, tailwind-merge, sonner, zustand (tech lead, `stack.md`).

## 2. Tokens: consume the variables, never raw values
The rule that replaces the CC rule ("tokens only"): **components use the shadcn token utilities (`bg-background`, `text-muted-foreground`, `border-border`, `bg-accent`, `ring-ring` …), never hex, rgb or Tailwind palette colours, except in the two lookup tables of section 4 (status and project colours), which are Orca's own.** The CC tests `ds-tokens.test.ts` and `ds-layering.test.ts` are replaced by a check that no `.tsx` outside `components/ui/` and the two tables contains a hex/rgb literal or a `cc-` class.

### Core (copy of `main.css` `:root` and `.dark`)
| Token (utility) | Light | Dark | Used for |
| --- | --- | --- | --- |
| `--background` (`bg-background`) | `#fff` | `#0a0a0a` | Page and pane ground |
| `--foreground` | `#0a0a0a` | `#f0f0f0` | Text, icons |
| `--card` / `--popover` | `#fff` | `#171717` | Cards, menus, dialogs, drawers |
| `--primary` / `--primary-foreground` | `#171717` / `#fafafa` | `#e5e5e5` / `#171717` | Primary button, checked switch |
| `--secondary`, `--muted` | `#f5f5f5` | `#262626` | Secondary button, quiet insets, lane fill |
| `--muted-foreground` | `#696969` | `#acacac` | Metadata, placeholders, inactive icons |
| `--accent` / `--accent-foreground` | `#f5f5f5` / `#171717` | `#404040` / `#f0f0f0` | Hover and selected rows (not a brand colour) |
| `--border` | `#e5e5e5` | `rgb(255 255 255 / .07)` | Hairlines between surfaces (decorative only) |
| `--input` | `#e5e5e5` | `rgb(255 255 255 / .15)` | **Not used for control edges, see delta below** |
| `--ring` | `#a1a1a1` | `#737373` | Focus ring |
| `--destructive` / `-foreground` | `#e40014` / `#fff` | `#ff6568` / `#450a0a` | Delete buttons, error text |
| `--sidebar`, `--worktree-sidebar` | `#fafafa`, `#f5f5f5` | `#171717`, `#2a2a2a` | Sidebar and shell frame |
| `--agent-question` / `-text` | orange-600 / orange-700 | orange-500 / orange-300 | Waiting for you |
| `--agent-working` / `-text` | yellow-500 / amber-700 | (text) yellow-400 | Claude working glyphs |
| `--status-warning` / `-text` | `#ca8a04` / mixed 70% into foreground | `#eab308` | Full access pill, warnings |
| `--radius` | 0.625rem (10 px); `rounded-md` 8, `rounded-lg` 10, `rounded-xl` 14 | same | Radius scale |
| `--shell-card-radius`, `--shell-card-inset` | `var(--radius-md)`, 6 px | same | Content card floating on the frame |
| `--chat-*` | computed mixes (canvas, user surface, code, composer) | same | Chat surfaces; copied with `native-chat-appearance.css` |

### Our deltas (two tokens, one rule)
| Delta | Value | Why | Orca precedent |
| --- | --- | --- | --- |
| `--ring` light | `#6b6b6b` (5.3:1 on `#fff`, 4.9:1 on `#f5f5f5`) | `#a1a1a1` is 2.6:1 (F-137) | Dark already passes at `#737373` |
| Focus ring strength | Replace `focus-visible:ring-ring/50` with `focus-visible:ring-ring` in every copied `ui/*` file (3 px ring stays) | The 50% ring is 1.5:1 light and 1.9:1 dark (F-137) | `button.tsx` `insetFocusRingClasses` already uses full `ring-ring` |
| New `--control-border` | light `#808080` (3.95:1 on `#fff`, 3.62 on `#f5f5f5`, 3.28 on `#eaeaea`); dark `#7a7a7a` (4.61 on `#0a0a0a`, 4.18 on `#171717`, 3.53 on `#262626`) | The edge of an input, select, textarea, checkbox, radio and a switch track must be 3:1 (F-138, F-139) | `--split-divider` ("must clear 3:1 against `--card`") and `Button variant="outline-strong"` |
| Where `--control-border` goes | `border-input` becomes `border-control-border` in `input.tsx`, `textarea.tsx`, `select.tsx` (trigger), `checkbox.tsx`, `radio-group.tsx`, `switch.tsx` (track border, unchecked) | | |

Register `--control-border` in `@theme inline` as `--color-control-border`. Everything else in `:root`/`.dark` is copied unchanged.

## 3. Type
Orca's scale (Tailwind defaults plus the `@theme` additions in `main.css` lines 43-54):

| Use | Utility | Size / line | Weight |
| --- | --- | --- | --- |
| Page title (`h1`) | `text-xl` (Orca's name/title input) | 20 / 28 | 600 |
| Home greeting | `text-2xl` | 24 / 32 | 600, `tracking-tight` |
| Stat number | `text-2xl tabular-nums` | 24 / 32 | 600 |
| Section and card heading | `text-settings-heading` | 15 / 21 | 600 |
| Body, buttons, menu items | `text-sm` | 14 / 20 | 400 / 500 |
| Settings description, secondary lines | `text-settings-detail` | 12.5 / 17 | 400 |
| Badges, hints, metadata | `text-xs` | 12 / 16 | 500 |
| Counts, keys, tiny labels | `text-2xs` | 11 / 16 | 500 |
| **Never for text Juan must read** | `text-3xs` (10 px) | | decorative only (F-144) |
| Chat messages | `--chat-font-size`, default 13 px, 12-28 px, user setting | line height 1.5 (1.2-2.2) | |
| Code | `text-chat-code` 12 px (12-24 user setting) | | |

Gone: Bricolage Grotesque, the 48 px greeting, the 32 px display title, `mono-xs` dates (dates use `text-xs tabular-nums`, sentence case). Geist is self-hosted (no Google Fonts at runtime, unchanged rule); mono is Orca's system stack, so no Geist Mono file ships. `overline` (11 px uppercase) becomes Orca's `SidebarSectionHeader` style (`text-2xs font-medium text-muted-foreground`, sentence case, no uppercase).

## 4. Two lookup tables that keep our meaning on Orca's palette

### Task status (lane, badge, card edge). Always icon + word; colour is never the only signal.
| Our status | Orca lane colour id | Tone class (text/icon) | Icon (Orca `workspace-status-icon-options`) | Word |
| --- | --- | --- | --- | --- |
| Pending | neutral | `text-muted-foreground` | `CircleDashed` | Pending |
| In progress | blue | `text-blue-600 dark:text-blue-300` | `ConductorProgressIcon` | In progress |
| Waiting for you | (Orca's question hue) | `text-agent-question-text` | `AgentQuestionIcon` (`components/agent/status/`) | Waiting for you |
| In review | violet | `text-violet-600 dark:text-violet-300` | `ConductorReviewIcon` | In review |
| Done | emerald | `text-emerald-700 dark:text-emerald-200` | `ConductorDoneIcon` | Done |

Lane look = Orca's `WorkspaceKanbanStatusLane`: top rule `border-t-<colour>/70`, fill `bg-<colour>-500/[0.04]` (neutral: `bg-background/55`). The lane's swatch dot uses the same `-600`/`-400` shades as project marks; the icon and the word carry the status. Do **not** use Orca's `--workspace-status-progress` (`#d4a300`, 2.3:1) or `--workspace-status-done` (`#c7a594`, 2.3:1) on light (F-141).

Claude's live state is separate, as in Orca: a working Claude shows `--agent-working-text` (amber-700 / yellow-400) on a spinner-free glyph (Orca's working glyph, static under reduced motion); a waiting Claude shows `--agent-question`. Never use `--agent-working` (yellow-500) for a thin glyph on light (1.9:1, F-142).

### Project colour (identification only, never text)
Six marks, Orca's lane palette: blue, sky, violet, amber, emerald, rose, drawn `bg-<c>-600 dark:bg-<c>-400` (3.2:1 to 5.7:1 on white, all 3:1 or better on `#0a0a0a`; Orca's own `-500` swatch is 2.2:1 to 2.8:1 for amber, emerald and sky, F-141). Stored keys stay (`cobalt` shows blue, `green` emerald, `teal` sky); no data migration. The swatch picker keeps its radio semantics and names the colour.

## 5. Shell and layout (Q-090 A: our layouts stay, Orca's surfaces)
- **Frame:** the window ground and sidebar use `--worktree-sidebar` (`--shell-frame`); the page is one floating card: `bg-background`, `rounded-[var(--shell-card-radius)]`, 6 px inset, as `AppWorkspaceShell`/`AppShellLeftColumn`. The window uses Orca's own 36 px title bar (DQ-024 = B, `title-bar.md`): the frame colour runs under it and `100dvh` rules subtract `--app-header-height`.
- **Sidebar:** full window height, nav list scrolls inside it, footer (Settings, status lines) pinned. Width 240 px at 768 px and wider. This is the answer to TR-047 (accept (a)): the nav list's scrollport gets `focus-visible` scroll-into-view (the browser does this for Tab) and a 1 px `border-t border-border` edge when content is hidden below. Under 768 px: the existing menu bar row (below the title bar) and overlay sidebar, drawn as Orca's `Sheet side="left"` with `w-72 max-w-full` (Orca `settings-page-renderer.tsx`).
- **Page:** content column max 784 px for Settings (Orca), 1152 px (`max-w-6xl`) for Home, Board, Due dates; side padding `px-6` (`--rail-page-gutter`), `px-4` under 640 px. `RailPageHeader` is the pattern for `PageHeader`: title, meta line, actions right, wrapping under 640 px.
- **Breakpoints:** 360 (floor, Electron `minWidth: 360`), 640 (`sm`), 768 (`md`, sidebar becomes a column), 1024 (`lg`, two-column Home), 1280. Orca has no 360 layout (its window floor is wider), so every 360 rule below is **ours, kept from v1**: Home one column, board lanes scroll sideways (2D content, WCAG 1.4.10 exception already accepted in v1), drawer and dialogs full width, Segmented fills the row under 400 px.
- **Surfaces:** cards `bg-card border border-border rounded-xl shadow-xs`; menus and popovers `bg-popover` with Orca's `floating-border`; dialogs `confirm` 420, `form` 480, `list` 520 (our `confirm`, `form`, `command` names map 1:1; `command` uses `Command` in a Dialog). Shadows are Orca's `shadow-xs` on controls and `shadow-floating` on overlays.

## 6. Motion
Orca's: `transition-[color,background-color,opacity]` on buttons, `tw-animate-css` fade/zoom 200 ms on dialogs, 200-300 ms slide on sheets, 150 ms on menus (`dropdown-menu.tsx`), tooltips, sonner's 400 ms fade, `activity-count-tween` 260 ms, text shimmer for "working".

**Our rule (F-148):** `@media (prefers-reduced-motion: reduce)` in our CSS entry sets `animation-duration`, `transition-duration` to 0.01 ms and `animation-iteration-count` to 1 for everything, `scroll-behavior: auto`, and removes the text shimmer and the count tween. Spinners (`animate-spin`) are replaced by Orca's static `LoadingSpinner` frame plus the word ("Loading…", "Sending…") so the state is not conveyed by motion. Orca's own "Reduce visual effects" setting (`data-reduce-effects` on the root) turns on automatically when the OS asks for reduced motion and stays user-switchable. Pulses: the live dot never pulses under reduced motion; otherwise at most 3 pulses (v1 rule DQ-004 stays, WCAG 2.2.2).

## 7. Focus and keyboard
- Focus ring: 3 px `ring-ring` (our full-strength variant), `outline-none`, on every interactive element; inset 2 px ring (`ghost-inset`, `ghost-on-accent-inset`) for controls at the edge of a clipped list. Never hidden by the sticky sidebar footer or the docked chat cards: scroll containers use `scroll-padding` equal to the pinned heights (WCAG 2.4.11).
- Radix gives Dialog, Sheet, Dropdown, Popover, Tooltip, Select, Tabs, Radio group, Switch and Checkbox their focus trap, Escape, arrow-key and typeahead behaviour. Where our v1 rule is stricter, ours wins and is listed in `component-map.md`: menu opens on the checked item, Home/End move, Escape returns focus to the trigger; Ctrl+] and Ctrl+[ move between the session page's areas (DQ-012); Ctrl+Z runs Undo while an Undo toast shows (DQ-003).
- Board: Space picks a card up, arrows move, Space drops, Escape cancels (dnd-kit keyboard sensor, **kept**); the grip opens the Move menu on click or Enter (DQ-001, **kept**). See F-147.
- Toasts: sonner's region is `aria-live="polite"`; Waiting-for-you and error toasts use `toast.custom` with `role="alert"`. Toasts with an action have `duration: Infinity` (DQ-003).

## 8. Icons
lucide-react only; no custom icons except `AgentQuestionIcon` and the three `Conductor*` status icons (copied from Orca). Mapping of our 47 names: home `House`, notes `NotebookText`, plus `Plus`, pause `Pause`, pen `Pencil`, play `Play`, spark `Sparkles`, close `X`, calendar `Calendar`, refresh `RefreshCw`, folder `Folder`, search `Search`, external `ExternalLink`, check `Check`, trash `Trash2`, menu `Menu`, video `Video`, terminal `SquareTerminal`, chat `MessageSquare`, dots `Ellipsis`, book `BookOpen`, copy `Copy`, list `List`, send `ArrowUp`, grip `GripVertical`, chevron `ChevronRight`, chevronDown `ChevronDown`, clock `Clock`, archive `Archive`, undo `Undo2`, settings `Settings` (the gear: Orca uses it for chat settings and Settings; the old "no gear" gap closes), stop `Square`, alert `TriangleAlert`, lock `Lock`, file `File`, arrowDown `ArrowDown`, question `CircleHelp`. An icon alone always has `aria-label` (Orca's `Tooltip` + `aria-label` pair); decorative ones `aria-hidden`.

## 9. Copy
Unchanged: Q-089 A (Orca's English for new things; settled strings stay), the v2 `copy.md` IDs, sentence case, "Claude" not "the agent", never "Orca". One difference from the CC voice rule: Orca's menu and dialog labels keep their own capitalisation (Title case never appears; "Don't continue at 5:10 PM" style). Buttons say what happens. Errors say what went wrong and how to fix it (Orca's `Couldn't …` pattern).

## 10. Layers (atomic design survives, with new names)
| Layer | Before (`src/ds/`) | After |
| --- | --- | --- |
| Tokens | `styles/tokens.css`, `cc.css` | `index.css` (Orca's `main.css` subset + our deltas), `@theme` |
| Atoms | Button, TextInput, Select, Tag, Kbd, … | `components/ui/*` (shadcn, Orca's copies) |
| Molecules | Menu, Field, Segmented, TaskCard, StatTile, … | `components/ui/*` composites + our `features/*` molecules built only from `ui/*` |
| Organisms | Board, Sidebar, Dialog, Drawer, Composer, … | `ui/dialog`, `ui/sheet`, Orca's `native-chat/*`, our Board/Sidebar/PageHeader |
| Template and pages | AppShell, `pages/*` | unchanged names; Orca's shell classes |

`ds-layering.test.ts` keeps its purpose (atoms do not import organisms) against the new folders.
