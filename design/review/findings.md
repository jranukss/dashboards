# Findings

From the ux-designer review on 2026-10-19. Severity uses Nielsen's scale: 0 = not a problem, 1 = cosmetic, 2 = minor, 3 = major, 4 = catastrophic. "Breaks" names the decision (Q-###), requirement (R-*), WCAG 2.2 criterion or heuristic (H#) that the finding breaks.

Totals: 88 findings. By severity: 23 major, 45 minor, 19 cosmetic, 1 not a problem. By status: 84 fixed, 4 won't fix.

| ID | Where | Breaks | Sev | Fix | Status |
|---|---|---|---|---|---|
| F-001 | Home header | Q-001 | 3 | Run button removed | fixed |
| F-002 | Board header | Q-001 | 3 | Run removed; "Archive project" opens the confirmation | fixed |
| F-003 | Context header | Q-001 | 3 | Same as F-002, plus the CLAUDE.md tag | fixed |
| F-004 | Archived banner | Q-008 | 3 | No "paused"; session sentences added | fixed |
| F-005 | AttentionPanel | Q-003/Q-036 | 3 | One Respond button per item | fixed |
| F-006 | Drawer | Q-003/Q-029 | 3 | No Quick reply on desktop sessions | fixed |
| F-007 | Drawer | not drawn | 3 | Full layout plus 7 states | fixed |
| F-008 | Toasts | Q-036 | 2 | Respond, not Reply | fixed |
| F-009 | Toast | WCAG 4.1.3, 2.4.11 | 2 | Roles, Close button, one region, clear of the drawer | fixed |
| F-010 | Dates | voice | 1 | Sentence case | fixed |
| F-011 | Due dates | Q-009–011 | 2 | Five groups, new filter | fixed |
| F-012 | Sidebar | Q-007 | 3 | Settings item and gear icon | fixed |
| F-013 | Settings | not drawn | 3 | New artboard | fixed |
| F-014 | Claude is working on | Q-021 | 2 | New ClaudeWorkingPanel component | fixed |
| F-015 | TaskCard | R-TASK-6, WCAG 1.4.1 | 3 | Overdue state | fixed |
| F-016 | TaskCard | WCAG 2.1.1, 4.1.2 | 3 | Card semantics and accessible names | fixed |
| F-017 | Board | Q-005 | 2 | Callbacks, Show older, states | fixed |
| F-018 | Tabs | WCAG 4.1.2 | 2 | Nav of links | fixed |
| F-019 | NavItem | 44px rule | 2 | 44px rows | fixed |
| F-020 | Segmented | WCAG 2.1.1 | 2 | Arrow keys, 44px | fixed |
| F-021 | Swatch | WCAG 4.1.2 | 2 | Radio swatches, SwatchGroup | fixed |
| F-022 | Dialog | WCAG 4.1.2 | 2 | ARIA wiring, alertdialog | fixed |
| F-023 | Drawer | WCAG 4.1.2 | 2 | aria-modal, title as focus target | fixed |
| F-024 | Toast icons | H4 | 1 | Alert icon for warnings | fixed |
| F-025 | Banner | WCAG 4.1.3 | 2 | Alert role, Close for one-time notices | fixed |
| F-026–F-029 | README copy | Q-001/003/008/009/012/029 | 1–2 | Rewritten | fixed |
| F-030 | Reordering | WCAG 2.5.7 | 3 | Move menu on the grip | fixed (Q-049) |
| F-031 | DueRow | WCAG 4.1.2 | 2 | One name per row, "No date", late as word and icon | fixed |
| F-032 | StatTile | WCAG 1.3.1 | 2 | Screen-reader label | fixed |
| F-033 | Loading | H1 | 2 | Skeleton component | fixed |
| F-034 | ProjectCard | Q-028 | 2 | "No tasks yet" | fixed |
| F-035 | CommandTrigger | WCAG 4.1.2 | 2 | Name, shortcut, disabled reason | fixed |
| F-036 | Agenda | R-MEET-1, Q-026 | 2 | Stale/unavailable states, "Now" | fixed |
| F-037 | Chat | Q-029, R-CL-33 | 2 | Composer and message states | fixed |
| F-038 | Client notes | editing | 2 | Edit pen and inline editor | fixed |
| F-039 | EmptyState | heading level | 1 | headingLevel prop | fixed |
| F-040 | Field | WCAG 3.3.1 | 3 | Errors wired and announced | fixed |
| F-041 | Inputs | missing states | 2 | Invalid, disabled, read-only | fixed |
| F-042 | Project picker | 12-option rule | 2 | Combobox | fixed |
| F-043 | Due field | Q-034 | 2 | DateInput | fixed |
| F-044 | Add task checkbox | 44px | 1 | 44px row | fixed |
| F-045 | Sidebar | WCAG 4.1.2, 1.4.1 | 3 | Accessibility fixes | fixed |
| F-046 | AppShell | WCAG 2.4.1, 1.4.10 | 3 | Skip link, narrow layout | fixed |
| F-047–F-050 | Requirement conflicts | — | 2–3 | CR-001 to CR-004 | fixed |
| F-051 | Question toast blocks the queue | H3 | 3 | Steps aside, merges, waits behind toasts with an action | fixed (Q-046, Q-050) |
| F-052 | Undo timing | WCAG 2.2.1 | 3 | No timer, Ctrl+Z | fixed (Q-047) |
| F-053 | Endless pulse | WCAG 2.2.2 | 3 | Three pulses (4.8 s), then steady; steady on page open | fixed (Q-048, Q-051) |
| F-054–F-059 | Copy and requirement gaps | — | 1–2 | CR-009 to CR-012, CR-014, CR-015 | fixed |
| F-060–F-065 | Contrast and touch targets | WCAG 1.4.3, 1.4.11, 2.5.8 | 1–2 | Token and CSS fixes | fixed |
| F-066 | Command bar input | WCAG 2.4.7 | 2 | Visible focus | fixed |
| F-067 | More options dialog | Q-001/002 | 3 | Rebuilt | fixed |
| F-068 | Archive dialog | Q-008/015 | 3 | Copy rewritten | fixed |
| F-069 | New project folder | R-PROJ-4 | 3 | Browse button plus suggestions | fixed |
| F-070 | Dialogs | not drawn | 2 | Seven dialogs drawn | fixed |
| F-071 | Command bar | Q-019/020 | 2 | States drawn | fixed |
| F-072 | Context tab | R-OS-23, Q-040/041/045 | 3 | Copy path, Background runs, archived artboard | fixed |
| F-073 | General live line | Q-022 | 1 | "Claude is replying…" | fixed |
| F-074 | Due count | Q-010 | 2 | Hidden at zero | fixed |
| F-075 | Page states | H1 | 2 | New artboard | fixed |
| F-076 | Menu | ⋯ pattern | 2 | New component | fixed |
| F-077 | Danger button | Dialog rule | 2 | Filled in dialog footers | fixed |
| F-078 | Raw px values | tokens only | 1 | Listed for the port | won't fix |
| F-079 | Hand-built headers on canvas | no custom markup | 1 | Canvas tool limit; the build mounts components | won't fix |
| F-080 | "Projects" crumb | H4 | 1 | Kept per requirement | won't fix |
| F-081 | Waiting colour on lane | WCAG 1.4.11 | 0 | Passes in context | won't fix |
| F-082 | Titles at 360px | WCAG 1.4.10 | 2 | Smaller sizes | fixed |
| F-083 | Drawer title editing | H4, 4.1.2 | 2 | Heading plus Edit title pen | fixed (DQ-005) |
| F-084 | Skeleton shimmer | WCAG 2.2.2 | 1 | Three cycles | fixed |
| F-085 | Stop icon | H6 | 1 | Added | fixed |
| F-086 | "Show" label | WCAG 3.3.2 | 1 | Visible label | fixed |
| F-087 | Home narrow order | WCAG 1.3.2 | 2 | Page order matches the narrow order | fixed |
| F-088 | Prompt-cut note | R-OS-24 | 1 | Drawn | fixed |
| F-108 | Home Tab order (CR13.02-03): banner buttons before Add task; Show all between title and Respond | WCAG 2.4.3, 1.3.2; Nielsen 4 | 2 | Both match the visual order, so the design is kept; the handoff now lists them | fixed (docs only) |
| F-109 | Design contradicted Juan: one-time "Claude keeps working" Banner (app-Helper, Banner README, handoff) | Q-062 = A; H8 | 2 | Removed everywhere in the design | fixed |
| F-110 | Terminal bar, accessible name and handoff said Ctrl Shift M | DQ-012 answered; WCAG 2.1.2 | 3 | TerminalPane `leaveKey` "Ctrl+] or Ctrl+[", spoken "Control plus right bracket or Control plus left bracket"; docs and canvas updated | fixed |
| F-111 | v2 design questions reused DQ-006..009 (v1 numbers) | H4 (consistency of records) | 2 | Renumbered DQ-010..013 with a mapping | fixed; plan/ and product/v2 still hold the old numbers (PO and tech lead) |
| F-112 | No tray, attention or Dock design (TQ-019 = C) | H1 | 3 | 8 images, menu, tooltip, state table, Dock badge; canvas "App · Tray and quit" | fixed; copy waits on PO (CR-V2-06) |
| F-113 | Attention could be colour only | WCAG 1.4.1, 1.4.11 | 3 | Dot appears (shape), plus tooltip and menu first row in words; dot ringed so every pair is 3:1 or better | fixed |
| F-114 | Settings → Machine had no Quit and stop Claude control, though C-HLP-18 puts it there | H7, requirement gap | 2 | Button added between Stop background helper and Copy path | fixed |
| F-115 | Quit and stop Claude confirm reused the helper-stop title ("Stop the background helper?"), which does not say the app quits | H2, H9 | 2 | "Quit and stop Claude?", body says "then Command Center quits", button "Stop and quit" | fixed; waits on PO (CR-V2-07) |
| F-116 | Windows: closing the window quits and Claude may wait unseen; no notice by Juan's choice | H1 | 3 | Settled by Juan (TQ-022 = B, Q-062 = A); recorded as a handoff risk, not reopened | won't fix (Juan's decision) |
| F-117 | Composer: paused rows (TR-041) were not designed; queued rows had Remove only, no tag per row, no Edit | Req gap (Q-067 D, Q-070 A, Q-071 B, Q-073 B), H1 | 3 | Paused line (Resume, Remove all), paused and queued rows with tag, Send, Edit, Remove, edit in place, failed-send line, note; canvas "Composer · paused and queued" | fixed |
| F-118 | Row buttons: Button sm is 32 px, house rule 44 px | WCAG 2.5.8 (house rule), H4 | 2 | `.cc-composer__act` sets 44 px | fixed |
| F-119 | "Paused" needed a warning style that is not colour alone; Tag had no warning tone | WCAG 1.4.1, 1.4.3 | 2 | Tag tone `warning` (6.2:1 light, 10:1 dark) with the pause icon and the word; paused border solid, queued dashed | fixed |
| F-120 | Buttons switched off by C-CHAT-30 or C-CHAT-15 to -17 give no reason to a keyboard or screen reader user (a disabled button cannot take focus) | WCAG 3.3.2, 4.1.3, H9 | 2 | The reason is always visible text; every off button points at it with `aria-describedby` | fixed |
| F-121 | Remove all has no confirm and no undo, next to Resume | H5 | 2 | Juan's choice (Q-073 B). Mitigated: ghost style, last, 4 px from Resume, acts on paused rows only | won't fix (settled) |
| F-122 | Edit box name "Edit paused message" does not contain its visible caption "Editing message" | WCAG 2.5.3 | 1 | CR-V2-09: one wording for both | waiting on PO (not sent) |
| F-123 | C-CHAT-33 shows for 5 s only | WCAG 2.2.1 (not applicable: the message is also in the log and announced) | 1 | Kept as the requirement says; announced through the status region | won't fix |
| F-124 | "Announced once" sentences risk double reading if the composer also had live regions | WCAG 4.1.3, H1 | 2 | Composer has no live region; the app writes all five into SessionLog `status` | fixed |
| F-125 | Archived rows: the C-CHAT-26 line promises "goes after your next message, or press Resume" with no Resume and no box | H2, H9 | 2 | Line hidden when read-only (DQ-018, assumed) | assumed, pending DQ-018 |
| F-126 | Long paused text: requirement says "wraps"; a tall row pushes the log away | H8 | 1 | Cut at 4 lines, Edit shows all (DQ-019, assumed) | assumed, pending DQ-019 |
| F-127 | TerminalPane named the screen with the whole sentence (TR-038) | WCAG 4.1.2, H10 | 2 | Name "Terminal input and output" (C-TERM-4), description by `aria-describedby` (C-TERM-5), new `keysDescription`, default worded from `leaveKey` | fixed |
| F-128 | Docked card (PermissionCard, QuestionCard): the whole card scrolled, so Send answers, its reason and the Allow buttons could sit below the fold (TR-044 item 1, CR16.03-05) | H1, H5; WCAG 2.4.11 | 3 | Card is head, middle, foot; docked, only the middle scrolls and the foot has a top border on the card surface. A flex item, not a sticky overlay, so no focus is ever hidden and no scroll padding is needed (the tech lead's assumed sticky + scroll-padding was not needed) | fixed |
| F-129 | With a card docked the log shrank to 0 to 32 px and the page overflowed (BUG-111, TR-044 item 2) | H1; WCAG 1.4.10 | 3 | Tokens `session-log-min` 6rem and `dock-min` 15rem (20rem under 480px); log flex basis 0 with the floor; the dock gives way first; header and composer never shrink. Measured: 1280 x 700 keeps the log at 96 px, no page scroll | fixed |
| F-130 | Pinning the footer would hide the Always allow rule ("npm test · saved in this folder's local Claude settings") if it stayed under the buttons in the scrolled part | H5 (error prevention): the person must see what Always allow saves | 3 | The rule sits in the foot, above the buttons; Always allow still points at it with `aria-describedby` | fixed |
| F-131 | The ticket's assumption "page does not scroll at 360 x 700 with a card" cannot hold: header about 200 px, composer about 200 px, log floor 96 px, card floor 320 px | H8 (trade-offs made visible) | 2 | Ruled: below the floors the page scrolls up and down, never sideways, and nothing is hidden. Measured need: about 230 px of page scroll at 360 x 700, about 55 px at 800 x 600. Alternatives are DQ-020 | assumed A, pending DQ-020 |
| F-132 | "New messages" pill overlapped the Waiting chip at 360 (BUG-111) | H1 | 2 | The 6rem floor removes the cause; while the log is under 12rem high the pill moves to the right edge (container query) | fixed |
| F-133 | The note link ("Tell Claude what to do instead") lived in the footer; a footer with a wrapping link is not a stable height | H4, WCAG 2.4.3 | 2 | Moved to the end of the middle (scrolls with the body); Tab order is now heading, command or diff, note link, Allow once, Always allow, Deny; handoff updated | fixed |
| F-134 | PermissionCard README said the buttons are full width under 480px; they wrap at content width | H4 (docs match the build) | 1 | README corrected | fixed |
| F-135 | session-view.md item 1 and AC 12 say the dock "scrolls inside when taller" but not that the heading and buttons stay, nor that the log has a floor | Requirement gap | 2 | CR-V2-10 (wording proposed) | waiting on PO (not sent) |
| F-136 | TR-041 and TR-038 show "not sent" in plan/v2 but were designed on 2026-11-21 (commit 5963884). Re-checked 2026-11-25 against Juan's Q-067 D, Q-068 A, Q-069 C, Q-070 A, Q-071 B, Q-072 A, Q-073 B and session-view AC 17 to AC 41: nothing is missing in the design | Traceability | 1 | No design change; the plan's request log and T16.15 (blocked) need updating by the tech lead | fixed (info) |

## 2026-12-13 · Orca look (Q-077 C, Q-090 A): Orca's tokens and components against WCAG 2.2 AA and our floor
Full detail with ratios in `handoff/orca-look/accessibility.md`. Columns as above.

| ID | Finding | Heuristic / WCAG | Sev | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| F-137 | Orca focus ring: light `--ring #a1a1a1` is 2.58:1; the painted `ring-ring/50` is 1.54:1 light, 1.88:1 dark | 2.4.7, 1.4.11 | 3 | Light `--ring #6b6b6b`; `ring-ring/50` becomes `ring-ring` in our `ui/*` copies | fixed (spec) |
| F-138 | Edge of inputs, selects, textareas, checkbox, radio: `--input` 1.26:1 light, 1.48 to 1.58:1 dark | 1.4.11 | 3 | New `--control-border` (`#808080` light, `#7a7a7a` dark) | fixed (spec) |
| F-139 | Switch off-track `muted-foreground/30`: 1.51:1 light, 1.77:1 dark | 1.4.11 | 3 | Border `--control-border` on the unchecked track; no `compact` size | fixed (spec) |
| F-140 | Checkbox 16 px, switch 36x20: under 24 px | 2.5.8 | 2 | Whole label row is the target; hit area extended; 44 px on coarse | fixed (spec) |
| F-141 | Orca status tokens `#d4a300` and `#c7a594` are 2.3:1 light; `-500` project swatches 2.2 to 2.8:1 | 1.4.11, 1.4.1 | 3 | Lane tone classes with icon and word; marks `-600` light / `-400` dark; check on selected swatch | fixed (spec) |
| F-142 | `--agent-working` yellow-500 glyph 1.92:1 on white | 1.4.11 | 2 | Use `--agent-working-text` (amber-700) | fixed (spec) |
| F-143 | `muted-foreground` on `accent` passes by 0.06 (4.56, 4.57) | 1.4.3 | 1 | Rule: no other surface under muted text; guard in token test | noted |
| F-144 | `text-3xs` 10 px for hints | readability, 1.4.4 | 2 | 11 px floor for text Juan reads; zoom setting | fixed (spec) |
| F-145 | Dictation button in Hold mode has no click or key handler; state shown by icon | 2.1.1, 4.1.3 | 3 | Space/Enter keydown and keyup; text state in a status region | fixed (spec) |
| F-146 | Orca button, tab and toast-close sizes 24 to 36 px; none 44 px | 2.5.8 (pass), house rule | 2 | `pointer-coarse:` 44 px (Orca's own precedent) | fixed (spec) |
| F-147 | Orca's board: pointer and native drag only, no key handler, no role | 2.1.1, 2.5.7 | 3 | Keep dnd-kit, grip Move menu, announcements; copy look only | fixed (spec) |
| F-148 | Most Orca motion ignores `prefers-reduced-motion` (19 files guard it) | 2.2.2, house rule | 2 | Global rule; spinners static plus word; OS turns Reduce visual effects on | fixed (spec) |
| F-149 | No 360 px layout in Orca: sheet `w-3/4` = 270 px, settings list `w-64`, `whitespace-nowrap` buttons | 1.4.10 | 3 | `max-sm:w-full` drawer; Settings list in a Sheet under 768 px; wrapping buttons in cards | fixed (spec), QA to verify |
| F-150 | sonner region is polite; errors and "Claude needs an answer" not assertive | 4.1.3, 2.2.1 | 2 | `toast.custom` with `role="alert"`; `duration: Infinity` with an action | fixed (spec) |
| F-151 | Orca virtualises board lanes | 2.1.1, 4.1.2 | 2 | Ours are not virtualised | fixed (spec) |
| F-152 | "Approve for me" (Orca) vs "Auto" (ours) | H4 | 1 | "Auto" everywhere (Q-089 A) | fixed (spec) |
| F-153 | Orca usage tone (`account-card-usage.tsx`) changes the percent colour only (warning, urgent) | 1.4.1 | 2 | Add `TriangleAlert` from 80% and the word "Limit reached" at 100%; figures stay text | fixed (accounts.md) |
| F-154 | With a hidden native frame, any full-window page without the drag strip (helper "couldn't start", quit, update) cannot be moved or closed from the window | 2.1.1, H3 (user control) | 3 | Every whole-window static page carries the 36 px `.titlebar` drag strip and the overlay padding | fixed (title-bar.md) |
