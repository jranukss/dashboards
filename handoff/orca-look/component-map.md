# Component map: our design system to Orca

Orca paths are under `src/renderer/src/` at commit 521097c8. "Keep" = behaviour or rule of ours that must survive the swap (a finding or a decision); the tech lead's tests for the old component become the acceptance for the new one. The 58 components in `design/system/project/components/` are all listed. Props stay close to today's (see `components.md` v1 and `v2/components.md`) so pages change little; the swap is inside.

## Atoms
| Our component | Replaced by (Orca) | Keep / delta |
| --- | --- | --- |
| Button (primary, secondary, ghost, danger; sm, md, lg; loading) | `components/ui/button.tsx`: `default`, `secondary`, `ghost`, `destructive`; `sm`, default, `lg`, `icon` | `loading` = Orca's `LoadingSpinner` inside, `aria-busy`, disabled; "disabled with the reason beside it" stays (`disabled-reason-scan.test.ts`). Our `primary` = Orca `default` (near-black), so the one coloured call to action is gone by Juan's choice. Delta: `pointer-coarse:min-h-11` on every size (F-146). |
| IconButton | `Button size="icon"` + `Tooltip` | `aria-label` required (Orca pairs them). Delta: `pointer-coarse:size-11` (Orca's own pattern in `NativeChatDictationButton`). |
| Kbd | `components/ui/ShortcutKeyCombo.tsx` | `<kbd>` kept. |
| Icon | lucide-react (`design-spec.md` §8) | |
| StatusBadge | `ui/badge.tsx` + status icon from the status table | Word always visible. |
| Tag (neutral, claude, outline, accent) | `ui/badge.tsx` (`secondary`, `outline`) | `claude` tag = `Badge variant="secondary"` with the Claude mark; `accent` tone dropped (no accent colour). |
| ColorDot | `bg-<colour>-500 size-2 rounded-full` span | `aria-hidden`; name beside it. |
| LiveDot | Orca's agent-status glyph (`components/agent/status/`) | No pulse under reduced motion; max 3 pulses (DQ-004); `pulse` prop stays. |
| TextInput | `ui/input.tsx` | Delta: `border-control-border` (F-138). Invalid = `aria-invalid` + Orca's destructive border. |
| TextArea | `ui/textarea.tsx` | Same delta. Composer is not this (see Composer). |
| Select (native) | `ui/select.tsx` (Radix) | Over 12 options use Combobox (kept). Native `<select>` is gone; the e2e specs that drive it change. |
| DateInput | `ui/input.tsx type="date"` + Clear button | Orca itself uses native `type="date"` (`github-project/cells/ProjectCellValueEditors.tsx`). Kept native: typing a date stays possible. `ui/month-calendar.tsx` is **not** used. |
| Swatch | `ui/radio-group.tsx` item drawn as a coloured circle | Name = colour; check mark when selected (not colour alone). |
| Choice | `ui/radio-group.tsx` / `ui/checkbox.tsx` + `ui/label.tsx` | Whole row is the label (F-140). |
| Skeleton | `bg-muted animate-pulse rounded-md` blocks (Orca `ArtifactsPageSkeleton` pattern) | Static under reduced motion; `aria-hidden`, region `aria-busy`. |
| Prose | Orca markdown: `native-chat/markdown/` (react-markdown, GFM, KaTeX, sanitize) | Same renderer for chat and Weekly sync notes. |
| SessionBadge | `ui/badge.tsx` + `AgentStatusIcon` | Text + icon (Permission, Question, Stopped). |

## Molecules
| Our component | Replaced by (Orca) | Keep / delta |
| --- | --- | --- |
| Field | `ui/label.tsx` + `settings/form-controls/SettingsFormControls.tsx` row pattern | `aria-describedby` for hint and error; error `role="alert"`. |
| Segmented | `ui/tabs.tsx` size `segmented` (`SettingsSegmentedControl`) | `role="radiogroup"` semantic is Radix Tabs' tablist in Orca; **keep radiogroup** (it chooses a value, not a view): use `ui/toggle-group.tsx type="single"` with `aria-label`. Full width under 400 px. |
| SwatchGroup | `ui/radio-group.tsx` | One Tab stop, arrow keys. |
| Combobox | `ui/command.tsx` inside `ui/popover.tsx` (Orca `NativeChatModelCombobox` pattern) | ARIA 1.2 combobox naming kept; "No project matches". |
| Menu | `ui/dropdown-menu.tsx` | Keep: opens on the checked item, Home/End, Escape returns focus, `danger` item = Orca `variant="destructive"`, hints = `DropdownMenuShortcut`, radio = `DropdownMenuRadioItem`. |
| Tabs | `ui/tabs.tsx` `line` variant | With `href`: stays a `nav` of links with `aria-current="page"` (route tabs, not panels): style only, not Radix Tabs. Counts keep their spoken name. |
| NavItem | Orca sidebar row (`sidebar/`, `AppRail` buttons): `bg-accent` when active | `aria-current="page"`; overdue count = text plus `CircleAlert`, not colour only. |
| StatTile | `ui/card.tsx` + count `text-2xl tabular-nums` + status icon | Read as "‹label›, N"; loading skeleton; live dot. |
| StatusBar | `ui/progress.tsx`-style segmented bar, `role="img"` with text label | Segment colours from the status table. |
| TaskCard | `sidebar/workspace-board/surface/WorkspaceKanbanCard.tsx` look: `bg-card border rounded-lg shadow-xs`, title `text-sm font-medium`, metadata `text-xs text-muted-foreground`, status icon | **Keep our drag layer** (dnd-kit), the grip + Move menu, the question line (C-ASK-*), the one action button, due and late marks, archived read-only. Never Orca's `use-workspace-kanban-*-drag` hooks (F-147). Focus ring around the whole card (`:has()` fact in `open-items.md`). |
| MeetingRow | List row: `Button variant="ghost"`-style row + `Badge` for "Next"/"Now" | Join named "Join ‹title›". |
| DueRow | Same row pattern as MeetingRow | One button, built name; late = `CircleAlert` + word. |
| ChatMessage | `native-chat/messages/rows/*` (user bubble `chat-user-surface`, assistant plain text) | Weekly sync Assistant uses the same rows with no tools; receipts (filed, undone) = Orca's notice row (`messages/notices/`). |
| ActivityGroup | `native-chat/messages/disclosure/` + `tools/` rows | Chat parity (CP-03 to CP-30). |
| CodeBlock | `native-chat/markdown/` code block (Shiki) | Copy button named "Copy code". |
| SessionNote | `native-chat/messages/notices/` | |
| SessionRow | `components/dashboard/DashboardAgentRow.tsx` look | One row per session; Respond is the only button. |
| Toast | `ui/sonner.tsx` + `NoticeCloseButton` | Keep DQ-002, DQ-003, Q-050: custom queue wrapper (question toast steps aside, merges "Claude needs answers in N tasks", no timer when it has an action, Ctrl+Z). Close button shows on focus, not hover only; 44 px on coarse (F-146). |
| EmptyState | Orca's centred empty block: icon `size-8 text-muted-foreground`, `h2 text-sm font-semibold`, sentence `text-xs text-muted-foreground`, action `Button` | Heading level prop stays. |
| CommandTrigger | `ui/button.tsx variant="outline"` with `ShortcutKeyCombo`, opens `ui/command.tsx` in `ui/dialog.tsx` | Name = placeholder + key. |

## Organisms
| Our component | Replaced by (Orca) | Keep / delta |
| --- | --- | --- |
| AppShell | `app-shell/AppWorkspaceShell.tsx`, `AppShellLeftColumn.tsx` classes (frame + floating card) | Skip link, `<main>` landmark, 360 top bar (ours). |
| Sidebar | `components/sidebar/index.tsx`, `SidebarSectionHeader.tsx`, `status-bar/` segments for the status lines | Full height, footer pinned (TR-047 accepted). Items and counts as today. |
| PageHeader | `components/rail-page/RailPageHeader.tsx` | One `h1`; breadcrumb `nav`/`ol`; actions wrap. |
| Board, BoardColumn | `viewport/WorkspaceKanbanStatusLane.tsx`, `WorkspaceKanbanLaneCardList.tsx` look | **Keep** dnd-kit, announcements, drop target, "Show older (N)", read-only, empty/loading. |
| ProjectCard | `ui/card.tsx` | Link name = visible text. |
| AgendaPanel, AttentionPanel, ClaudeWorkingPanel | `ui/card.tsx` + `dashboard/DashboardAgentRow.tsx` rows; counts as `Badge` | Keep: one button per row, count rule (home.md), refresh button named "Refresh calendar". |
| ClientNotes | `ui/card.tsx` list + `ui/textarea.tsx` editor | Edit named "Edit note: ‹first words›". |
| ChatPanel | `native-chat/composer` (simplified) + message rows | Enter sends, Shift+Enter adds a line. |
| Dialog | `ui/dialog.tsx` (`confirm`, `form`, `list`) + `dialog-parts.tsx` | `alertdialog` for destructive confirms (Radix `AlertDialog` is not in Orca's ui: use `Dialog` with `role="alertdialog"`, as Orca's confirm dialogs do); narrow = full-width bottom sheet kept. |
| Drawer | `ui/sheet.tsx side="right"` | Orca `w-3/4 sm:max-w-[560px]`; **delta:** `max-sm:w-full max-sm:max-w-full` (F-149). Header and footer fixed, body scrolls. |
| Banner | `PaneTopWarningBanner` / `ArtifactsPageErrorBanner` pattern: `border-b`, `bg-quiet-banner-surface` or `bg-destructive/10`, `text-xs`, `Button size="xs"` | `role="status"`, `alert` when something broke; icon + text, never colour only. |
| StartupNotice | Same banner pattern, full width | Whole-window helper pages (static HTML) inline Orca's token CSS, see `supersession.md`. |
| Composer | `native-chat/composer/NativeChatComposerPane.tsx`, `controls/`, Tiptap (Q-078 A) | Chat parity CP-39 to CP-55; deltas CP-46, CP-48 in `settings.md`. |
| PermissionCard, QuestionCard | `native-chat/prompts/NativeChatApprovalCard.tsx`, `NativeChatQuestionCard.tsx` | Chat parity CP-32 to CP-35; docked above the composer, footer pinned (DQ-011, T16.22). |
| SessionHeader | `native-chat/pane/actions/NativeChatPaneHeader.tsx` | Chat | Terminal switch, Copy session ID (CP-85), chat settings button. |
| SessionLog | `native-chat/conversation/` + `viewport/` (virtualised) | CP-01 to CP-30. |
| TerminalPane | `components/terminal-pane/` + xterm | Our `term-*` ANSI colours stay (each is AA-verified on `term-bg`); `term-bg` = `--background` light, `#0a0a0a`-family dark; `minimumContrastRatio: 4.5` stays. Ctrl+] / Ctrl+[ stay. |
| Cover (project cover) | `ui/card.tsx` header | Colour mark + name. |

## Not replaced
dnd-kit board layer (`features/board/DragBoard.tsx`), the CSS `:has()` focus rule, `Toast` queue logic, `menuPlacement`/`roving` helpers if Radix does not cover a case, and our copy IDs.
