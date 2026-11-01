# E03 · Design system port

Status: in-progress

## Goal
The 44 CC design-system components exist as typed React 19 components in `src/ds/`, matching the handoff version, in light and dark, with their accessibility contracts tested.

## What Juan can verify when it is done
- Open http://127.0.0.1:5280/__ds (dev only): every component in every state, light and dark.
- Fonts load with no network (Bricolage Grotesque, Geist, Geist Mono).
- Switching Windows to dark mode switches the gallery live.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T03.01](T03.01-tokens-styles-fonts-theme.md) | Tokens, styles, fonts and theme | T01.01 | agent | M | yes |
| [T03.02](T03.02-atoms-1.md) | Atoms: Icon, Button, IconButton, StatusBadge, Tag, ColorDot, LiveDot, Kbd | T03.01 | agent | M | no |
| [T03.03](T03.03-atoms-2.md) | Atoms: TextInput, TextArea, Select, Swatch, DateInput, Skeleton | T03.01 | agent | S | yes |
| [T03.04](T03.04-molecules-1.md) | Molecules: Field, Segmented, SwatchGroup, Combobox, Menu, Tabs, NavItem | T03.02, T03.03 | agent | M | no |
| [T03.05](T03.05-molecules-2.md) | Molecules: StatTile, StatusBar, MeetingRow, DueRow, EmptyState, CommandTrigger | T03.04 | agent | S | no |
| [T03.06](T03.06-molecules-3.md) | Molecules: TaskCard, ChatMessage, Toast | T03.04 | agent | M | yes |
| [T03.07](T03.07-organisms-1.md) | Organisms: Sidebar, PageHeader, ProjectCard, Banner | T03.05 | agent | M | no |
| [T03.08](T03.08-organisms-board.md) | Organisms: BoardColumn and Board | T03.06 | agent | S | yes |
| [T03.09](T03.09-organisms-panels.md) | Organisms: AgendaPanel, AttentionPanel, ClaudeWorkingPanel, ChatPanel, ClientNotes | T03.05, T03.06 | agent | M | no |
| [T03.10](T03.10-organisms-overlays-shell.md) | Organisms and template: Dialog, Drawer, AppShell | T03.07 | agent | M | yes |
| [T03.11](T03.11-label-in-name-navitem-tabs.md) | Label in Name for NavItem and Tabs (design system 1792945762-258b) | T03.05 | agent | S | yes |
| [T03.12](T03.12-menu-placement.md) | Menu placement: render outside clipping ancestors, flip and stay inside the viewport | T03.06 | agent | M | yes |
| [T03.13](T03.13-tr006-atoms-and-forms.md) | Port TR-006 fixes: Tag, Button, Swatch, Select, DateInput, Segmented, Field/Combobox | T03.03, T03.04 | agent | M | yes |
| [T03.14](T03.14-tr006-rows-cards-chat.md) | Port TR-006 fixes: DueRow, MeetingRow, TaskCard, ChatMessage | T03.05, T03.06 | agent | S | yes |
| [T03.15](T03.15-qa-fixes-combobox-chatpanel.md) | Port fixes from QA: Combobox list is not a tab stop; ChatPanel ignores the Enter that ends an IME composition | — | agent | S | yes |
| [T03.16](T03.16-tr008-tr009-chatmessage-attentionpanel.md) | Port TR-008 and TR-009: "Your message with code" and no AttentionPanel aside while loading | — | agent | S | yes |
| [T03.17](T03.17-tr012-tr013-boardcolumn-pageheader.md) | Port TR-012 and TR-013: no lane counts while loading; PageHeader actions before meta in the Tab order | T05.02 | agent | S | yes |
