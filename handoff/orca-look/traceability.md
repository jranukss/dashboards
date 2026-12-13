# Traceability: decisions and requirements to the Orca look

| Requirement or decision | Satisfied by | Where | Gap |
| --- | --- | --- | --- |
| Q-077 C: whole app in Orca's look | Tokens, kit, shell, all screens | `design-spec.md`, `component-map.md`, `screen-map.md` | none |
| Q-090 A: our layouts and behaviour stay | Screen rows "What stays" | `screen-map.md` | none |
| Board drag, keyboard drag, Move menu (DQ-001, WCAG 2.5.7), "drag must not regress" | Board and TaskCard rows; F-147 | `component-map.md`, `accessibility.md` | none; dnd-kit kept |
| CP-46 Dictation, Q-085 A, Q-091 A | Settings → Voice; composer mic | `settings.md` §4 | Voice cleanup/vocabulary excluded pending CR-V2-13 |
| CP-48 Full access, Q-079 B, Q-093 A | Permission picker | `settings.md` §6 | DQ-023 (confirm or not) |
| CP-75 Auto-continue, Q-082 B | Settings → Chat → Behavior; usage-limit card menu | `settings.md` §3 | none |
| CP-76 Switch account, Q-083 B | Usage-limit card | `settings.md` §5 | Only on a limit (note in `open-items.md` 7) |
| CP-84 Chat text size and width | Settings → Appearance → Chat UI; header chat-settings menu | `settings.md` §2 | none |
| CP-85 Copy session ID | Session header menu | `component-map.md` SessionHeader | none |
| WCAG 2.2 AA contrast, 1.4.11, 2.4.7, 2.4.11 | F-137 to F-143 | `accessibility.md` | Rendered check pending (QA) |
| 44 px targets, 2.5.8 | F-140, F-146 | `accessibility.md` | none |
| Reduced motion | F-148 | `accessibility.md`, `design-spec.md` §6 | none |
| 360 px, 1.4.10 | F-149 | `accessibility.md`, `design-spec.md` §5 | Rendered check pending (QA) |
| TR-047 sticky sidebar | Shell | `supersession.md` §4 | none |
| TR-049 accounts design (a to f) | Accounts pane, sign-in dialog, project row, labels, usage | `accounts.md` | C-ACC copy placeholders pending (product owner) |
| DQ-024 B Orca title bar | Shell | `title-bar.md` | New tickets for the tech lead |
| ADR-019 licence headers | Kit | `sizing.md` | none |
