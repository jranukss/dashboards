# Design changelog

## 2026-10-19 · UX review (ux-designer)
- DS 1792457762-c004, then 1792459563-db41. F-005, F-009, F-012, F-014 to F-025, F-031 to F-046, F-060 to F-065, F-076, F-077, F-082, F-084, F-085.
  - Files: components/bundle.js, bundle.css, index.d.ts, tokens.json (`line-control` light #7d8696, `mono-xs` sample), README.md, 31 component READMEs, 23 previews.
  - New components: ClaudeWorkingPanel, DateInput, Skeleton, SwatchGroup, Combobox, Menu.
  - New icons: settings, stop, alert.
- Canvas 1792459635-87c1. F-001 to F-004, F-006 to F-008, F-010, F-011, F-013, F-028, F-030 (option D drawn), F-066 to F-075, F-083.
  - Edited: v2-Home, v2-Board, v2-Context, v2-Archived, v2-General, v2-Weekly, v2-Due, v2-Task-drawer, v2-Dialogs, parts-Atoms, parts-Molecules, parts-Organisms.
  - New: v2-Settings, v2-Drawer-states, v2-Dialogs-more, v2-States, v2-Home-narrow, v2-Board-narrow.
  - Updated: ds/cc copy refreshed; designSystems record set to 1792459563-db41.
- DS 1792460000-c12f: filled danger button in dialog footers (F-077); `.cc-home` layout so the DOM order is the Q-018 narrow order (F-087).
- Canvas 1792459801-21c7: drawer state #7 (In review). Canvas 1792460025-2d04: v2-Home uses `.cc-home`; ds/cc refreshed; designSystems record set to 1792460000-c12f.

## 2026-10-19 · Juan's answers (Q-046 to Q-049, DQ-005) and assumed Q-050 / Q-051
- DS 1792460760-4753, then 1792460871-f248. F-030, F-051, F-052, F-053, F-083.
  - bundle.js: TaskCard grip opens the Move menu (Space still drags), Board `onMove` builds it, Menu trigger hooks, Toast `shortcut`, LiveDot `pulse` with pass-through props.
  - bundle.css: the pulse is off by default; `.cc-live--pulse` runs 3 × 1.6 s, then a steady ring.
  - Also: index.d.ts, the DS README (principles, motion), READMEs for LiveDot, Toast, TaskCard, Board, Menu and Drawer, previews for Toast, Board and LiveDot.
- Canvas 1792460890-ff28.
  - Board and General pass `onMove`; one Board card shows the menu open.
  - New artboard "Project · Archived · Context" (v2-Context-archived); the archived Context tab links to it.
  - Prompt-cut note (R-OS-24): a More options variant and a toast on "More dialogs and command bar states".
  - Toasts: merged question toast, an Undo toast with Ctrl Z, and a caption with the region rules.
  - UI parts › Molecules label updated; ds/cc refreshed; designSystems record set to 1792460871-f248.
- Canvas 1792466428-2036: Windows notifications row in Settings → Claude (TR-002/TR-003, F-089; Tweak `notifications`).
- Canvas 1792467819-c984: Settings section 4 becomes "Claude model" with caption and read-only 7-day cost line (CR-017, Q-052, Q-053; Tweak `claudeCalls`).

## 2026-10-25 · TR-005 (Label in Name)
- DS 1792945607-b3aa. F-090. DueRow, NavItem and Tabs build their names from the visible content in visible order; hidden text only adds the full due date and what a count means. Checked by markup output; axe not run here.
- Other rows checked: TaskCard title button (name starts with the visible title), TaskCard action, Respond, Undo and Join (names start with the visible label) already pass.
- TR-005 addendum: CommandTrigger drops its aria-label; the name is its visible placeholder plus the key.

## 2026-10-25 · TR-006
- DS 1792968625-1a4f. F-091 to F-104 (one per TR-006 item 1 to 14): bundle.js (Select readOnly, DateInput focus, Combobox aria-invalid, TaskCard clamp spans, ChatMessage scroll region), bundle.css, index.d.ts and 12 component READMEs. The canvas's own copy of the bundle is still old (open item 13).

## 2026-10-26 · TR-007
- Docs only, no bundle change: ProjectCard link name is its visible text in order ("name folder summary"), status bar aria-hidden (WCAG 2.5.3, as TR-005). ChatPanel log is focusable (tabIndex 0); Enter sends, Shift+Enter adds a line, Enter during IME composition ignored (Q-029). Files: handoff/components.md, design/system ProjectCard and ChatPanel READMEs.

## 2026-10-26 · TR-008, TR-009, TR-010
- F-105 (TR-008): ChatMessage code region is named "Your message with code; use arrow keys to scroll" for `you`, "‹sender›'s message…" otherwise. The always-on tab stop stays (WCAG 2.1.1; the region can scroll).
- F-106 (TR-009): AttentionPanel shows no text beside the heading while `loading` (the skeleton is the status); "Nothing needs you" only once the answer is known (WCAG 4.1.3 / Nielsen 1).
- F-107 (TR-010): Combobox listbox is `tabIndex={-1}`; focus stays in the input (ARIA 1.2).
- Files: design/system bundle.js, ChatMessage, AttentionPanel and Combobox READMEs, handoff/components.md; canvas ds/cc copy refreshed (also closes handoff open item 13). Design system 1793050119-adb8, canvas 1793050199-53c8. Checked by server-rendering; axe not run.

## 2026-10-26 · TR-011
- Records T03.10's accepted departures. Drawer root is a `div` (was `aside`) with `role="dialog"` `aria-modal`; AppShell narrow top bar is a `<header>`; modality is Tab trap + `aria-modal` + scrim, not `inert`; gallery shows AppShell by iframe (dev only). Open risk: a Menu inside a Dialog or Drawer portals outside the `aria-modal` subtree (T06.04 AC 8).
- Files: design/system bundle.js (two tag changes, parses), Drawer, Dialog, AppShell READMEs, handoff/components.md. Not republished to the claude.ai artifacts in this run.

## 2026-10-26 · TR-012, TR-013
- TR-012: BoardColumn shows no lane count while `loading`, and its section is named "‹status›, loading" (was "0 tasks").
- TR-013: PageHeader DOM order is crumb, eyebrow, title, actions, meta (was meta before actions); CSS grid keeps the layout, actions drop below the meta under 640px. `.cc-head__main` removed from the component, kept in CSS for static artboards.
- Files: design/system bundle.js, bundle.css, BoardColumn and PageHeader READMEs; canvas ds/cc copy refreshed (also picks up TR-011's Drawer and AppShell tags); handoff/components.md. Parses and server-renders; not republished to the claude.ai artifacts, axe not run.

## 2026-11-11 · CR13.02-03 (F-108)
- Home Tab order documented: banner buttons, Add task, command trigger, waiting items (title, Show all, Respond), Show N more, agenda, working rows, cards. Visual order unchanged.
- Files: handoff/screens/home.md, handoff/components.md, handoff/design-spec.md, design/system AttentionPanel and Banner READMEs. Not republished to claude.ai artifacts.

## 2026-11-19 · TR-036 (v2: Claude in the app)
- Design system (working copy). New: Choice, SessionBadge, Prose, CodeBlock, ActivityGroup, SessionNote, SessionRow, PermissionCard, QuestionCard, Composer, SessionHeader, SessionLog, TerminalPane, StartupNotice (58 components in all); icons lock, file, arrowDown, question; tokens term-* (21 colours, both themes, every ANSI colour 4.5:1 on term-bg) and chat-width.
- Changed, backward compatible: Menu (checked items, desc, placement up, showLabel, triggerLabel, disabled, focus management, Home and End, closes on blur), ChatMessage (variant plain, streaming), AttentionPanel (kind, countLabel), Banner and Segmented READMEs, DS README (layers, voice, terminal colours, motion, icons).
- Copy follows product/v2/copy.md. Files: design/system/project/{tokens.json, tokens.css, README.md, components/bundle.js, bundle.css, index.d.ts}, 14 new component folders, the Menu, ChatMessage, AttentionPanel, Banner and Segmented READMEs.
- Canvas (working copy): 14 artboards "App · …" and 2 sheets "Session components" (light and dark); ds/cc refreshed.
- Checked: the bundle parses; 58 of 58 previews and 55 prop scenarios server-render under Node with React 18; every artboard's tags balance and its renderVals runs; 64 new colour pairs pass in both themes. axe and a real browser were not run.


## 2026-11-19 · TR-037 (tray, no notice, terminal keys)
- Findings F-109 to F-116 (design/review/findings.md). Juan's answers recorded in decisions.md; v2 design questions renumbered DQ-006..009 → DQ-010..013; new DQ-014 to DQ-017.
- Design system (working copy): TerminalPane `leaveKey` now two combinations ("Ctrl+] or Ctrl+["), default and spoken name changed; README, index.d.ts, Banner README (no helper notice), Dialog README (Quit and stop Claude), system README (tray images). bundle.js parses; 58 of 58 components render under Node with React 18.
- Canvas (working copy): new artboard "App · Tray and quit"; "App · Background helper" loses the notice and gains the Quit and stop Claude button; "App · Session dialogs" #4 uses the new title and body; "App · Terminal pane states and colours" gains section 7 (areas) and a new caption; ds/cc/components/bundle.js refreshed. Not published (blocked in this environment).
- New files: design/tray/make-tray-icons.py, preview.png, contrast.txt; 8 images in handoff/v2/tray/; handoff/v2/screens/tray-and-quit.md. Handoff v2 README, design-spec, components, session-page, background-helper, entry-points, open-items, traceability updated.

## 2026-11-21 · TR-041 (paused rows) and TR-038 (terminal name)
- Findings F-117 to F-127; CR-V2-09 (not sent); DQ-018, DQ-019 (assumed).
- Design system (working copy): Composer gains `paused`, `onSendPaused`, `onRemovePaused`, `onEdit`, `onResume`, `onRemoveAllPaused`, `pausedBusy`, `pausedDisabled`, `editing` with `onEditChange`, `onEditSave`, `onEditCancel`, and `note`; queued rows gain Edit; the row tag and the group names change (first 60 characters). Tag tone `warning`; icon `pause` (37 icons). TerminalPane: group named by C-TERM-4, described by C-TERM-5, new `keysDescription`.
- Files: design/system/project/{README.md, components/bundle.js, bundle.css, index.d.ts}, components/{Composer,Tag,TerminalPane}/README.md, Composer and Tag previews.
- Canvas (working copy): new sheets "Composer · paused and queued" and its dark twin; ds/cc bundle refreshed. Not published to claude.ai.
- Handoff: v2 components.md (Composer, TerminalPane), design-spec.md, screens/session-page.md, open-items.md, traceability.md.
- Checked: bundle parses; 58 of 58 previews server-render under Node with React 18; Composer states screenshotted in Chromium (light and 360 px, no sideways scroll); warning tag 6.17:1 light, 9.98:1 dark; muted and danger text on the row background 5.27:1 or better in both themes. axe and a screen reader were not run.

## 2026-11-25 · TR-044 (docked cards) and the TR-041 / TR-038 re-check
- Findings F-128 to F-136; CR-V2-10 and the CR-V2-09 resend (not sent); DQ-020, DQ-021 (assumed).
- TR-041 and TR-038: designed 2026-11-21 (5963884); re-checked against Juan's Q-067 to Q-073 and session-view AC 17 to AC 41, no change needed. The plan's "not sent" status is out of date.
- Design system (working copy): PermissionCard and QuestionCard are head, middle and foot (`.cc-prompt__scroll`, `.cc-prompt__foot` > `.cc-prompt__actions`); docked, only the middle scrolls. The Always allow rule moves above the buttons and the note link into the middle. Tokens `session-log-min` 6rem and `dock-min` 15rem (20rem under 480px). SessionLog keeps the floor, flex basis 0, and is a size container; New messages moves right while the log is under 12rem. The dock and the column shrink (`flex: 0 1 auto`), the composer does not. Previews of both cards gain a docked 260 px box.
- Files: design/system/project/{tokens.css, tokens.json, README.md, components/bundle.js, bundle.css}, components/{PermissionCard,QuestionCard,SessionLog}/README.md, PermissionCard and QuestionCard previews.
- Canvas (working copy): new artboard "App · Session · docked card in a 1280 × 700 window"; ds/cc refreshed (tokens, bundle).
- Handoff: v2 components.md, design-spec.md, screens/session-page.md, open-items.md (28 to 30), traceability.md.
- Checked: bundle parses; 58 of 58 previews server-render under Node with React 19; Chromium measurements (1280 x 700, 1280 x 900, 800 x 600, 360 x 700 and 360 x 600; command, edit, plan and two-question cards): log at least 96 px, card head and foot visible, no sideways scroll; 1280 x 700 no page scroll; 360 x 700 needs about 230 px of page scroll (DQ-020). No new colour pairs. axe and a screen reader were not run; the artboard was not rendered in the canvas tool.

## 2026-12-13 · Orca look (Q-077 C, Q-090 A)
- Findings F-137 to F-152; CR-V2-11 to CR-V2-13 (not sent); DQ-022 to DQ-024 (assumed, non-blocking). TR-047 answered (accepted).
- Design system and canvas: **no change, no new version**. They are retired as the source of the look (frozen, see handoff/orca-look/supersession.md). The working copies in `design/system/` and `design/canvas/` stay until the restyle's last ticket merges.
- New files: handoff/orca-look/{README, design-spec, component-map, screen-map, settings, accessibility, supersession, sizing, traceability, open-items}.md. Banner lines added to handoff/{README, design-spec, components}.md and handoff/v2/{README, design-spec, components}.md.
- Checked: contrast ratios calculated (Node script, WCAG luminance) for 60 pairs in both themes; Orca classes read in components/ui; no browser, axe or screen reader run.

## 2026-12-13 (later) · DQ-022 to DQ-024 answered, TR-049 answered
- Findings F-153, F-154. DQ-022 A, DQ-023 A, DQ-024 B recorded in decisions.md and open-questions.md.
- New: handoff/orca-look/title-bar.md (Orca's own title bar, effects on shell, 360 px, helper pages, tests), handoff/orca-look/accounts.md (answer to TR-049: Settings → Accounts, sign-in dialog, project row, labels and badges, Start disabled, usage). Updated: README, design-spec §5, settings §1 and §6, open-items, supersession, traceability.
- Design system and canvas: still no new version.
