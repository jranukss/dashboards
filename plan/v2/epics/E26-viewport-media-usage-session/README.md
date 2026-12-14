# E26 · Chat parity: viewport, media, usage, MCP and session (CP-62 to CP-87), and the acceptance

Status: todo · created 2026-12-13 (tech lead) from Juan's chat-parity decisions (Q-076 to Q-093, `product/decisions.md`), `product/chat-parity/`. The v2 release waits for this epic (Q-087 A).

## Goal and what Juan can verify when it is done
Find, long chats, the New marker, the rail, Add to chat, the right-click menu, images and notes, previews, the usage-limit card with auto-continue and Switch account, `/usage`, MCP tray and apps, sign-in and install rows, chat settings, `/resume`, automatic titles; then Juan's side-by-side acceptance.

## Design
ADR-023 (Orca's chat stack: vendored tree, store, bridge, adapter, journal), ADR-024 (Orca's look), ADR-025 (Git checkpoints), ADR-019 and ADR-022 as amended; architecture §12. Orca is reading material at 521097c8 (upstream 58442480 touched none of the chat, accounts or rate-limit code); each ticket re-checks its files before it starts.

## Order
- Chains: T26.01 → T26.02 → T26.03; T26.08 → T26.09, T26.11 → T26.12; T26.13 → T26.14 (after T23.13) and T26.15 → T26.16 (after T21.06); T26.19 → T26.20, T26.21 → T26.22.
- T26.27 (with Juan) needs every parity ticket and T23.19; it comes before T19.01.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T26.01](T26.01-find-helper.md) | Find in chat, helper side: search the whole transcript, also unloaded history | T22.17 | agent | M | yes (E24, E25 tickets) |
| [T26.02](T26.02-find-bar.md) | Find in chat: Ctrl+F bar, matches, Previous and Next, folded rows open | T26.01 | agent | M | no |
| [T26.03](T26.03-virtualized-transcript.md) | Very long chats stay fast: rows drawn near the viewport | T26.02 | agent | M | no |
| [T26.04](T26.04-new-marker.md) | A "New" marker at the first unseen row | T22.17 | agent | S | yes (other E26 tickets) |
| [T26.05](T26.05-message-rail.md) | Rail of Juan's messages beside the transcript | T22.17 | agent | M | yes (other E26 tickets) |
| [T26.06](T26.06-add-selection-to-chat.md) | Select text, "Add to chat" quotes it into the box | T22.13 | agent | M | yes (other E26 tickets) |
| [T26.07](T26.07-context-menu.md) | Right-click menu on the transcript (copy, reply, fork, rewind, open) | T24.25, T24.27, T24.31, T24.20, T26.24 | agent | M | no |
| [T26.08](T26.08-image-tiles-gallery.md) | Image thumbnails and the gallery viewer | T22.17 | agent | M | yes (other E26 tickets) |
| [T26.09](T26.09-image-menu.md) | Image menu: Copy image, Download | T26.08 | agent | S | no |
| [T26.10](T26.10-text-file-preview.md) | Text and file attachment preview: Copy contents, Save file, Open in editor | T22.17 | agent | M | yes (other E26 tickets) |
| [T26.11](T26.11-image-notes.md) | Notes on an image: box or pin a spot, numbered notes sent with the message | T26.08, T25.08 | agent | M | no |
| [T26.12](T26.12-video-notes.md) | Notes on a video frame (capture frame) | T26.11 | agent | M | no |
| [T26.13](T26.13-usage-limit-card.md) | Usage-limit card docked above the box | T22.17, T21.12 | agent | M | no |
| [T26.14](T26.14-auto-continue.md) | Auto-continue at the reset, on by default, cancellable | T26.13, T23.13 | agent | M | no |
| [T26.15](T26.15-switch-account-helper.md) | Switch account in the helper: copy the conversation, rebind the session | T26.13, T21.03, T21.05 | agent | M | no |
| [T26.16](T26.16-switch-account-ui.md) | Switch account on the usage-limit card; "Moved to ‹account›" divider | T26.15, T21.06 | agent | M | no |
| [T26.17](T26.17-usage-dialog.md) | `/usage`: the account usage dialog for this chat's account | T21.12, T25.05 | agent | M | no |
| [T26.18](T26.18-continue-after-interruption.md) | Continue after an interruption | T22.17 | agent | S | yes (other E26 tickets) |
| [T26.19](T26.19-mcp-helper.md) | MCP servers in the helper: status, reconnect, toggle, sign-in | T22.17 | agent | M | yes (other E26 tickets) |
| [T26.20](T26.20-mcp-tray.md) | `/mcp` tray on the box's top edge | T26.19, T25.05 | agent | M | no |
| [T26.21](T26.21-mcp-apps-helper.md) | MCP apps in the helper: resources, tool calls, asks | T26.19 | agent | M | no |
| [T26.22](T26.22-mcp-apps-frame.md) | MCP apps in a sandboxed frame in the reply | T26.21, T24.03 | agent | M | no |
| [T26.23](T26.23-sign-in-and-install-rows.md) | Not signed in row; Claude Code not installed card and strip | T22.17, T21.05 | agent | M | yes (other E26 tickets) |
| [T26.24](T26.24-chat-settings-button-and-session-id.md) | Chat settings in the session header (text size, width, Reset) and Copy session ID | T23.14 | agent | S | no |
| [T26.25](T26.25-resume-and-session-history.md) | `/resume` opens Session History; "Replace this chat?" | T25.05 | agent | M | no |
| [T26.26](T26.26-automatic-title.md) | Automatic chat title made by Claude | T22.17 | agent | M | yes (other E26 tickets) |
| [T26.27](T26.27-parity-acceptance-with-juan.md) | Chat parity acceptance with Juan, side by side with Orca | T22.17, T23.19, T24.31, T24.24, T24.22, T24.21, T24.19, T24.18, T24.17, T24.16, T24.14, T24.12, T24.11, T24.08, T24.06, T24.05, T24.04, T24.01, T25.01, T25.06, T25.09, T25.10, T25.11, T25.12, T25.13, T25.15, T25.17, T25.21, T25.22, T25.23, T25.26, T26.03, T26.04, T26.05, T26.06, T26.07, T26.09, T26.12, T26.14, T26.16, T26.17, T26.18, T26.20, T26.22, T26.23, T26.25, T26.26 | with Juan | S | no |

## Batches (2026-12-13)
Juan approved the simplified pipeline: one engineer run per batch, one commit per sub-ticket, every acceptance criterion kept; QA only for batches with UI or board drag. Scope unchanged. Full table: `../../batches.md`.

| Batch | Sub-tickets | Depends on | Pipeline |
| --- | --- | --- | --- |
| B26.01 | T26.01, T26.02, T26.03 | B22.10 | review → QA → merge |
| B26.02 | T26.04, T26.05, T26.06 | B22.08, B22.10 | review → QA → merge |
| B26.03 | T26.24, T26.07 | B23.08, B24.09, B24.11, B24.12, B24.14 | review → QA → merge |
| B26.04 | T26.08, T26.09, T24.22 | B22.10 | review → QA → merge |
| B26.05 | T26.10, T25.09 | B22.08, B22.10 | review → QA → merge |
| B26.06 | T26.11, T26.12 | B25.04, B26.04 | review → QA → merge |
| B26.07 | T26.13, T26.14, T26.18 | B21.03, B22.10, B23.08 | review → QA → merge |
| B26.08 | T26.15, T26.16, T26.17 | B21.02, B21.03, B21.04, B25.02, B26.07, T21.03 | review → QA → merge |
| B26.09 | T26.19, T26.20 | B22.10, B25.02 | review → QA → merge |
| B26.10 | T26.21, T26.22 | B24.01, B26.09 | review → QA → merge |
| B26.11 | T26.23, T26.26 | B21.02, B22.10 | review → QA → merge |
| B26.12 | T26.27 | B22.10, B23.10, B24.01, B24.02, B24.03, B24.04, B24.05, B24.06, B24.07, B24.08, B24.09, B24.10, B24.12, B24.14, B25.01, B25.03, B25.05, B25.06, B25.07, B25.09, B25.10, B25.11, B26.01, B26.02, B26.03, B26.04, B26.05, B26.06, B26.07, B26.08, B26.09, B26.10, B26.11 | with Juan |
