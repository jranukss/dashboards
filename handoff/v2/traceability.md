# Traceability: TR-036 and product/v2 to design

Artboard names are on the canvas page "Redesign" ("App · …") unless marked UI parts. GAP = not designed; PO = needs the product owner; Juan = open question.

| Requirement | Screen / artboard | Component | Status |
| --- | --- | --- | --- |
| TR-036 1 where a session lives | Session page; Session dialogs | AppShell page, `.cc-session` | Drawn: full page (DQ-010, was DQ-006, assumed) |
| 1 same for project and general sessions | Session lists | SessionHeader crumbs | Drawn |
| TR-036 2 Juan's message | Chat, working | ChatMessage you | Drawn |
| 2 Claude's text, markdown, code, long words (TR-023) | Chat, working | ChatMessage plain, Prose, CodeBlock | Drawn |
| 2 tool activity grouped and expandable | Chat; Session components | ActivityGroup | Drawn |
| 2 thinking hidden/shown | Session components | ActivityGroup (kind think) | Drawn hidden by default (session-view.md: "hidden by default") |
| 2 result line | Chat, working | SessionNote result (C-CHAT-3) | Drawn, duration only (Q-064 assumed) |
| 2 error row with Try again | Session components | SessionNote error | Drawn |
| 2 working indicator, reduced motion | Chat, working | SessionLog `working` | Drawn, no endless animation |
| 2 divider before history | Chat, working | SessionNote divider | Drawn |
| 2 queued messages | Chat, working | Composer `queued` | Drawn above the box (CR-V2-02, DQ-011, was DQ-007) |
| 2 stopped state with hint | Session components; Drawer | SessionNote stopped | Drawn (C-CHAT-8 to -11) |
| TR-036 3 permission card (command, path, diff, Allow once, Always allow, Deny with note, answered, cancelled) | Chat, waiting; Session components | PermissionCard | Drawn |
| 3 plan approval (not in TR-036; product owner asked) | Session components | PermissionCard kind plan | Drawn |
| TR-036 4 question card (1 to 4, options, multi, Other, disabled Send with reason, answered) | Chat, Claude has questions; Session components | QuestionCard, Choice | Drawn |
| TR-036 5 composer, Send, Stop, mode pill (4 modes), model pill | Chat, working | Composer | Drawn |
| 5 disabled with a reason (TR-024) | Session components | Composer `disabledReason`, `lockedMode` | Drawn (C-CHAT-15, -16, C-SES-11, C-SES-10) |
| TR-036 6 header: editable title, owner, status, switch, menu | Chat; Session components | SessionHeader | Drawn |
| R-CL-34 closing does not stop (sessions.md 12) | Header menu "Close" | SessionHeader menu | Drawn; traceability line R-CL-34 in `plan/v2/traceability.md` should change (PO) |
| TR-036 7 terminal frame, colours, font | Session · Terminal; Terminal pane states | TerminalPane, `term-*` tokens | Drawn, both themes |
| 7 leaving the terminal (WCAG 2.1.2) | Session · Terminal; Terminal pane states (areas) | TerminalPane bar | Drawn, Ctrl+] and Ctrl+[ (DQ-012 answered by Juan); areas DQ-016 assumed |
| 7 copy and paste hint | Terminal pane states | TerminalPane | Drawn; paste needs no clipboard-read permission (keyboard paste event) |
| 7 exited, reconnecting | Terminal pane states | TerminalPane | Drawn (C-TERM-2, -3) |
| TR-036 8 project session list | Project · Claude sessions tab | Tabs, SessionRow | Drawn (Q-055 = C assumed); product owner asked for the preferred option |
| 8 general conversations entry | General conversations; sidebar | Sidebar item, SessionRow | Drawn (Q-056 = A assumed) |
| 8 TaskCard, drawer, Home, AttentionPanel rows for requests | Where sessions show up; Task drawer with sessions | TaskCard, AttentionPanel `kind`, ClaudeWorkingPanel | Drawn; counts wording PO (CR-V2-03) |
| 8 no Open in Claude desktop / terminal | all | none | Removed everywhere |
| TR-036 9 helper Settings row, confirm, update banner, window states | Background helper | Machine row markup, Dialog, Banner, StartupNotice | Drawn |
| 9 Machine row as a component | Background helper | none (markup, like v1's rows) | GAP by choice: v1 Machine rows are markup; a `MachineRow` molecule is worth adding when Settings is ported (tech lead) |
| product/v2 start-in-claude: More options | Session dialogs | Dialog markup, Segmented, Select | Drawn (C-START-3 to -17) |
| product/v2 switch-view | Session dialogs | Dialog | Drawn (C-SW) |
| sessions.md 22 archived read-only | Task drawer #6; Session components | SessionHeader `readOnly`, Composer | Drawn |
| sessions.md 18, 19 toasts, no toast for the open session | Where sessions show up | Toast | Toasts drawn; the "focused window" rule is behaviour |
| Q-062 no one-time notice (Juan: A) | Background helper | none | Removed from the design, 2026-11-19 |
| Q-063 Quit and stop Claude (Juan: B) | Tray and quit; Session dialogs #4; Background helper | Dialog, Button | Drawn |
| TQ-019 = C tray icon and attention (ADR-021) | Tray and quit | native; 8 images in `tray/` | Drawn (menu wording proposed, CR-V2-06) |
| TQ-022 = B close behaviour per platform | Tray and quit, section 5 | none | Specified; no UI on Windows |
| macOS Dock badge | Tray and quit | native | Specified |
| TR-037 item 8: Ctrl+[ is Escape | Terminal pane states | TerminalPane | Documented |
| Q-061 Delete session | none | Menu item | GAP: menu item named in the spec; no Undo toast mockup (reuses the v1 Undo toast) |
| Q-060 session to task | none | none | Not in v2 |
| Free-standing empty state wording | none | EmptyState | GAP: PO (CR-V2-01) |
| Loading skeletons for lists and the log | none | Skeleton | Specified in screens, not drawn |

## TR-041 and TR-038 (2026-11-21)
| Requirement | Artboard | Component | Status |
| --- | --- | --- | --- |
| session-view "Paused messages": tag, line C-CHAT-26, Resume, Remove all, Send, Edit, Remove | Composer · paused and queued, items 1, 2 | Composer `paused` | Drawn |
| Edit in place on paused and queued rows, C-CHAT-28, C-CHAT-30 | items 3, 4 | Composer `editing` | Drawn |
| Failed send C-CHAT-29 | item 2 | Composer `paused[].sendError` | Drawn |
| Too late C-CHAT-33 | item 5 | Composer `note` | Drawn |
| Disabled with reasons C-CHAT-15 to -17 | items 6, 7 | Composer `pausedDisabled`, `pausedBusy` | Drawn |
| Archived read-only rows | item 8 | Composer `readOnly` | Drawn; line hidden (DQ-018) |
| C-CHAT-32, C-CHAT-34 announcements | not drawn (not shown) | SessionLog `status` | App behaviour, in components.md |
| C-TERM-4, C-TERM-5 | Terminal pane states and colours | TerminalPane `keysDescription` | Done |
| session-view item 1 and AC 12: dock at most 60% high; AC 12a (proposed, CR-V2-10): heading and buttons stay in view, the log keeps 6rem, the page scrolls only when the floors cannot fit | App · Session · docked card in a 1280 × 700 window; App · Session · Chat · 360px | PermissionCard and QuestionCard (head, middle, foot), SessionLog `session-log-min`, token `dock-min` | Drawn; wording waits on the product owner (CR-V2-10); 360 trade-off in DQ-020 |
