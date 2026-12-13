> **2026-12-13: look superseded.** Juan moved the whole app to Orca's look (Q-077 C, Q-090 A). Colours, type, radii, icons, CC component names and artboard links in this file are replaced by [orca-look/README.md](orca-look/README.md). States, keyboard, copy and responsive rules here still apply.

# Design spec

## Tokens and how to use them
- **Source of truth:** `design/system/project/tokens.json`, compiled to `tokens.css` as CSS custom properties. Components read only these variables, plus the type classes (`.display-xl`, `.display`, `.title`, `.stat`, `.heading`, `.body`, `.body-strong`, `.small`, `.caption`, `.overline`, `.mono`, `.mono-sm`, `.mono-xs`).
- **Colour, light and dark:**
  - Surfaces: `bg`, `surface`, `surface-2`, `lane`, `overlay`, `scrim`, `line`, `line-control`.
  - Text: `ink`, `ink-2`, `muted`.
  - Accent: `accent` (+ `-hover`, `on-`, `-soft`, `-ink`), `focus`.
  - Status: `status-{pending,progress,waiting,review,done}` with `-soft` and `-ink`.
  - Other: `danger` (+ `-soft`, `on-danger`), `claude` / `on-claude`, `project-{cobalt,violet,green,amber,rose,teal}`.
- **Space:** `space-1` 4 · `-2` 8 · `-3` 12 · `-4` 16 · `-5` 20 · `-6` 24 · `-8` 32 · `-10` 40 · `-14` 56.
- **Radius:** `radius-xs` 4 · `-sm` 6 · `-md` 10 · `-lg` 14 · `-xl` 20 · `-full`.
- **Shadow:** `shadow-card`, `shadow-raised`, `shadow-overlay`.
- **Size:** `control-sm` 32, `control-md` 44, `control-lg` 52, `sidebar-width` 264, `drawer-width` 560.
- **Theme switching:**
  - `:root` and `[data-theme="light"]` hold light; `[data-theme="dark"]` holds dark (it also sets `color-scheme: dark`).
  - The app sets `data-theme` on the root. "System" (the default, Q-017) follows `prefers-color-scheme` and switches live. Light and Dark pin it.
  - `AppShell theme` pins one subtree.
- **Fonts:** Bricolage Grotesque (display), Geist (sans), Geist Mono (mono), from Google Fonts through `bundle.css`'s `@import`. In a local app, self-hosting them is fine; the families stay the same.
- **Contrast:** every text pair is 4.5:1 or better in both themes, and every control border, focus ring and status mark is 3:1 (checked 2026-10-19).
  - Fixed in this review: light `line-control` is now #7d8696.
  - Focus inside the dark next-meeting callout uses `on-claude`.
  - Never quiet text with opacity.
- **Raw values to map while porting (F-078):** these values in `bundle.css` are not tokens yet. Map them to the nearest token or add tokens; don't keep the literals.
  - 8px radius (small buttons, segments, menu items), 9px (sidebar mark, banner icon), 5px (header mark), 12px (chat bubbles).
  - Font sizes 13, 14, 15 and 22px set directly on controls.
  - 22px badge and tag heights, 36px and 40px.
  - Gaps of 2, 6 and 10px.

## Atomic layers
| Level | Components |
| --- | --- |
| Tokens | tokens.json |
| Atoms | Icon, Button, IconButton, StatusBadge, Tag, ColorDot, LiveDot, Kbd, TextInput, TextArea, Select, Swatch, DateInput, Skeleton |
| Molecules | Field, Segmented, SwatchGroup, Combobox, Menu, Tabs, NavItem, StatTile, StatusBar, TaskCard, MeetingRow, DueRow, ChatMessage, Toast, EmptyState, CommandTrigger |
| Organisms | Sidebar, PageHeader, BoardColumn, Board, ProjectCard, AgendaPanel, AttentionPanel, ClaudeWorkingPanel, ChatPanel, ClientNotes, Dialog, Drawer, Banner |
| Template | AppShell |
| Pages | Home, Project board, Project context, Archived project, General tasks, Weekly sync notes, Due dates, Settings, Task drawer, dialogs |

Rules:
- Each layer composes only the layers below it.
- Components take data as props and never fetch.
- A pattern used twice becomes a component.
- The canvas artboards hand-build page headers and the shell with the same CSS classes (a tool limit, F-079). The build mounts `PageHeader` and `AppShell`.

## Layout, grid and breakpoints
- **Shell:** Sidebar (264px) plus main. Main pads `space-8` on the sides and `space-10` at the bottom; sections are `space-6` apart.
- **Main column:**
  - Home, Context and Weekly: a two-column flex. Content is `flex: 999 1 560px`, the side column `flex: 1 1 340px`. They wrap into one column when there is no room.
  - Due dates and Settings: max 840px.
  - Boards: full width; lanes `minmax(260px, 1fr)`, scrolling sideways.
- **Grids:**
  - Stat tiles: `repeat(auto-fit, minmax(min(150px,100%),1fr))`.
  - Project cards: `minmax(min(300px,100%),1fr)`.
  - Client cards: `minmax(min(240px,100%),1fr)`.
  - Drawer fields: `minmax(min(220px,100%),1fr)`.
- **Below 768px (Q-018):**
  - A sticky top bar (Menu button plus "Command Center"). The sidebar opens as an overlay from the left (`min(264px, 86vw)`); Escape and a scrim click close it.
  - Main pads 16px. display-xl becomes 34/40, display 26/32.
  - Dialogs become bottom sheets with buttons filling the row. The drawer goes full width without a radius.
  - Toasts sit 88px above the bottom while the drawer is open.
- **360px:** supported. Nothing scrolls sideways except board lanes, which is allowed under WCAG 1.4.10 because a board needs two dimensions.
  - Segmented options fill the width under 400px.
  - Home order on a narrow screen: header, command trigger, Waiting for you, Agenda, Claude is working on, All tasks, Projects. This is the DOM order. `.cc-home` (bundle.css) puts the side column on the right from 1100px up, spanning the main rows, so reading order and focus order agree at every width (F-087). Don't use CSS `order`.
- **Touch (`pointer: coarse`):** 32px card buttons and the grip grow to 44px.

## Motion
| Thing | Duration | Reduced motion |
| --- | --- | --- |
| Hover colour | 150ms ease | same |
| Button press | 1px translate, 100ms | none |
| LiveDot pulse | three pulses of 1.6s (4.8s, inside WCAG 2.2.2), only when a state changes while the page is open (Q-048, Q-051); then a steady dot with a static ring | steady dot with ring |
| Button and IconButton spinner | 0.8s linear | slowed to 2.4s (state still visible) |
| Skeleton shimmer | 1.6s, 3 cycles then static | none |
| Drawer | slides in from the right, 200ms ease-out (build value) | appears without sliding |
| Dialog | fades and scales 0.98 to 1, 150ms (build value) | fade only |
| Card lift on hover and drag | shadow change | no transform |

## Focus and keyboard
- **Focus ring:** 2px solid `focus` with a 2px offset on every interactive element (`.cc-root :focus-visible`).
  - A TaskCard shows the ring around the whole card while its title button has focus.
  - Inside the dark callout the ring is `on-claude`.
- **Skip link** "Skip to content" is the first Tab stop and goes to `main#cc-main`.
- **Global:** Ctrl+K opens the command bar anywhere (also from inside text fields). Escape closes the top layer: menu, then dialog or drawer, then the sidebar overlay.
- **Tab order:** sidebar, then the page in reading order. Each TaskCard is three stops: title (opens the drawer), grip (click or Enter opens the Move menu; Space starts a keyboard drag; Q-049 D), action button.
- **Tab order follows visual order (WCAG 2.4.3).** Banners come before the header's actions; an expander ("Show all") comes before the action under it ("Respond"). Do not fix order with `tabindex` above 0 or CSS `order`. Home's full path is in screens/home.md.
- **Composite widgets have one Tab stop each, and arrow keys move inside:** Segmented, SwatchGroup, the Tabs tablist variant, Menu, Combobox (arrows, Enter picks, Escape closes).
- **Dialogs and the drawer:**
  - They trap focus and return it to the opener on close.
  - Initial focus: forms go to the first field. Destructive confirmations go to Cancel. The drawer goes to its title heading, except Respond on a background run, which goes to the reply box.
  - Enter submits a dialog from a single-line field. In every composer, Enter sends and Shift+Enter adds a line (Q-029). In the CLAUDE.md editor and the note editor Enter adds a line; Ctrl+S saves CLAUDE.md.
- **Move menu (Q-049 D):** the single-pointer alternative to dragging (WCAG 2.5.7). Board builds it from `onMove(task, status, index)`: Move to top, Move up, Move down, Move to bottom (each disabled at the ends), then Move to ‹each other lane› (to the top of that lane).
- Keyboard drag (flows/move-task.md):
  - Space picks up; arrows move within a lane (up and down) and between lanes (left and right); Space drops; Escape cancels.
  - Each step is announced through the drag layer's live region.
- **Toasts never take focus.** Warnings are role alert, the rest role status, all inside one persistent region. With the drawer open, the region moves to the left of the drawer so it never covers the drawer footer (WCAG 2.4.11). While an Undo toast shows, Ctrl+Z runs its Undo (Q-047); outside text fields only, so it doesn't steal text undo.
- **Notes:** the Edit pen shows on hover and on keyboard focus, and always on touch.

## Icons
32 stroke icons (24 grid, 2px stroke, `currentColor`), listed in `CC.icons`:

home, notes, plus, pen, play, spark (Claude), close, calendar, refresh, folder, search, external, check, trash, menu, video, terminal, chat, dots, book, copy, list, send, grip, chevron, chevronDown, clock, archive, undo, settings, stop, alert.

- Sizes: 16 in controls, 18 in panel headings, 12 in badges, tags and meta.
- No emoji and no second icon set.
- An icon-only control is an IconButton, so it always has a name.
- `alert` always sits next to text (overdue, errors, warnings).

## Copy rules
- Plain sentences, from Juan's side of the screen. Sentence case everywhere; `overline` is the only uppercase style. Dates look like "Fri, Oct 16", "Oct 24", "Oct · Sat". Times are 24-hour (`14:30`). Counts are in mono.
- Buttons say what happens: "Archive project", "Unarchive project", "Start in Claude", "Delete task", "Delete project", "Open Settings", "Open a copy in Claude".
- Toasts repeat the action in the past tense ("Archived Playground"). The full list is in product/screens/dialogs.md.
- One term per thing:
  - Respond (never Reply; "Send reply" only on the send button).
  - Waiting for you.
  - Archive and Unarchive (never Close or Reopen).
  - General task.
  - Assistant (notebook) and Claude (Claude).
  - The statuses Pending, In progress, Waiting for you, In review, Done.
- Errors say what went wrong and how to fix it, for example "This project's folder isn't on this machine any more: ‹path›." with Change folder.
- Never "paused" (Q-008). No owner, branch, worktree or pull request words anywhere (Q-002).
- No exclamation marks, emoji or filler.
