# E25 · Chat parity: message box, requests and queue (CP-32 to CP-61, except the cards in E22)

Status: todo · created 2026-12-13 (tech lead) from Juan's chat-parity decisions (Q-076 to Q-093, `product/decisions.md`), `product/chat-parity/`. The v2 release waits for this epic (Q-087 A).

## Goal and what Juan can verify when it is done
Orca's composer with mentions, commands, skills, attachments, pasted text, suggestions, the permission picker with Full access, model and effort, context ring, goal mode, side chat, dictation (Voice), the trust and sign-in cards, steer, interrupt and reorder.

## Design
ADR-023 (Orca's chat stack: vendored tree, store, bridge, adapter, journal), ADR-024 (Orca's look), ADR-025 (Git checkpoints), ADR-019 and ADR-022 as amended; architecture §12. Orca is reading material at 521097c8 (upstream 58442480 touched none of the chat, accounts or rate-limit code); each ticket re-checks its files before it starts.

## Order
- Composer pickers share files: T25.03 → T25.05 → T25.06 run one after the other. Attachments: T25.07 → T25.08. Goal and side chat: helper then UI. Dictation: T25.18 → T25.19 → T25.20 (Settings → Voice, after T23.13) → T25.21. Queue: T25.24 → T25.25 → T25.26.
- `transcribe-cpp`'s licence is confirmed in T25.18 before it is added (ADR-023 decision 8).

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T25.01](T25.01-code-fence-language.md) | Code blocks in the box: pick the language and the fence is rewritten | T22.13 | agent | S | yes (E24 tickets; not other composer/editor tickets) |
| [T25.02](T25.02-primary-button-hints-notices.md) | The round primary button with key hints, composer notices, and the draft-not-saved mark | T22.13 | agent | M | no |
| [T25.03](T25.03-file-mentions.md) | `@` file mentions: picker and "File: ‹name›" pills | T22.13 | agent | M | yes (E24 tickets, T25.07) |
| [T25.04](T25.04-commands-catalog-helper.md) | The `/` command catalog in the helper: Claude's commands and the folder's `.claude/commands` | T22.17 | agent | M | yes (E24 tickets) |
| [T25.05](T25.05-commands-menu.md) | The `/` commands menu and commands that act on the chat | T25.04, T25.03 | agent | M | no |
| [T25.06](T25.06-skills.md) | Skills in the `/` menu and "Skill: ‹name›" pills | T25.05 | agent | M | no |
| [T25.07](T25.07-attachments-helper.md) | Attachments in the helper: intake, JPEG conversion, limits, sending images | T22.17 | agent | M | yes (T25.03) |
| [T25.08](T25.08-attachments-ui.md) | Attach files: +, drop, paste image, numbered chips, conversion ring; files on a question answer | T25.07, T22.15 | agent | M | no |
| [T25.09](T25.09-pasted-text-pill.md) | Large paste becomes a "Pasted text" pill; 256 KB per message | T22.13, T26.10 | agent | M | no |
| [T25.10](T25.10-prompt-suggestion.md) | Prompt suggestion as ghost text; Tab accepts | T22.13 | agent | M | yes (E24 tickets) |
| [T25.11](T25.11-permission-picker-full-access.md) | Permission picker with descriptions and Full access; mode-next-message row; Plan chip | T22.17 | agent | M | yes (E24 tickets) |
| [T25.12](T25.12-model-effort-fast-thinking.md) | Model combobox with search, effort, Fast mode, Thinking | T22.17, T21.03 | agent | M | yes (E24 tickets) |
| [T25.13](T25.13-context-ring.md) | Context ring: tokens used of the window, with a card on hover | T22.17 | agent | M | yes (E24 tickets) |
| [T25.14](T25.14-goal-helper.md) | Goal mode in the helper: `/goal`, journaling, pause, resume, clear | T22.17 | agent | M | no |
| [T25.15](T25.15-goal-ui.md) | Goal banner and chip: Pursuing goal, Pause, Resume, Clear | T25.14, T25.05 | agent | M | no |
| [T25.16](T25.16-side-chat-helper.md) | Side chat (`/btw`) in the helper: a fork beside the chat | T24.26 | agent | M | no |
| [T25.17](T25.17-side-chat-ui.md) | Side chat (`/btw ‹question›`) beside the chat | T25.16, T25.05 | agent | M | no |
| [T25.18](T25.18-dictation-local-engine.md) | Dictation, local engine: `transcribe-cpp`, model catalog, download and cache (Electron main) | T22.06 | agent | M | yes (E24 tickets) |
| [T25.19](T25.19-dictation-cloud-source.md) | Dictation, cloud source: OpenAI-compatible client and its key store | T25.18 | agent | M | no |
| [T25.20](T25.20-voice-settings-pane.md) | Settings → Voice: dictation mode and shortcut, microphone and test, speech model, the OpenAI-compatible service | T23.13, T25.18, T25.19 | agent | M | no |
| [T25.21](T25.21-dictation-mic.md) | The mic button: tap or hold, the listening pill, the shortcut, text at the caret | T25.20, T22.13 | agent | M | no |
| [T25.22](T25.22-trust-folder.md) | "Trust this folder?" when Claude Code asks | T22.14 | agent | S | yes (E24 tickets) |
| [T25.23](T25.23-sign-in-url-request.md) | Sign-in requested by a tool: open in the system browser, Decline, finished | T22.14 | agent | M | yes (E24 tickets) |
| [T25.24](T25.24-steer.md) | Steer: send a message now while Claude keeps working | T22.17, T25.02 | agent | M | no |
| [T25.25](T25.25-interrupt-and-send.md) | Interrupt & send: stop the turn and send this message now | T25.24 | agent | S | no |
| [T25.26](T25.26-reorder-queue.md) | Reorder queued messages by drag or Up and Down keys | T25.25 | agent | M | no |

## Batches (2026-12-13)
Juan approved the simplified pipeline: one engineer run per batch, one commit per sub-ticket, every acceptance criterion kept; QA only for batches with UI or board drag. Scope unchanged. Full table: `../../batches.md`.

| Batch | Sub-tickets | Depends on | Pipeline |
| --- | --- | --- | --- |
| B25.01 | T25.01, T25.02 | B22.08 | review → QA → merge |
| B25.02 | T25.03, T25.04, T25.05 | B22.08, B22.10 | review → QA → merge |
| B25.03 | T25.06, T25.13 | B22.10, B25.02 | review → QA → merge |
| B25.04 | T25.07, T25.08 | B22.09, B22.10 | review → QA → merge |
| B25.05 | T25.10, T25.11, T25.12 | B22.08, B22.10, T21.03 | review → QA → merge |
| B25.06 | T25.14, T25.15 | B22.10, B25.02 | review → QA → merge |
| B25.07 | T25.16, T25.17 | B24.11, B25.02 | review → QA → merge |
| B25.08 | T25.18, T25.19 | B22.04 | review → merge (no QA) |
| B25.09 | T25.20, T25.21 | B22.08, B23.08, B25.08 | review → QA → merge |
| B25.10 | T25.22, T25.23 | B22.09 | review → QA → merge |
| B25.11 | T25.24, T25.25, T25.26 | B22.10, B25.01 | review → QA → merge |
