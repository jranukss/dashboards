# E24 · Chat parity: the transcript (CP-01 to CP-30)

Status: todo · created 2026-12-13 (tech lead) from Juan's chat-parity decisions (Q-076 to Q-093, `product/decisions.md`), `product/chat-parity/`. The v2 release waits for this epic (Q-087 A).

## Goal and what Juan can verify when it is done
Claude's replies, tools, diffs, thinking, to-dos, background commands, subagents, notices, links, images, visuals, reply, fork and rewind (with Git checkpoints) all behave and look as in Orca.

## Design
ADR-023 (Orca's chat stack: vendored tree, store, bridge, adapter, journal), ADR-024 (Orca's look), ADR-025 (Git checkpoints), ADR-019 and ADR-022 as amended; architecture §12. Orca is reading material at 521097c8 (upstream 58442480 touched none of the chat, accounts or rate-limit code); each ticket re-checks its files before it starts.

## Order
- All start after T22.17 except where listed. Tickets in different folders run in parallel; chains: T24.02 → T24.03; T24.07 → T24.08, T24.09 → T24.10 → T24.11; T24.13 → T24.14; T24.15 → T24.16; T24.23 → T24.24; T24.26 → T24.27; T24.28 → T24.29 → T24.31 with T24.30.
- T24.22 waits for the gallery (T26.08); T24.27 for the `/` menu (T25.05); T24.11 for the Settings layout (T23.13).

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T24.01](T24.01-markdown-math-and-paced.md) | Replies: math, headings one level below the page, and paced streaming | T22.17 | agent | M | yes (any E24 ticket not touching markdown/: not T24.02, T24.03) |
| [T24.02](T24.02-code-blocks.md) | Code blocks: Shiki highlighting, language label, Copy code, Wrap lines | T22.17 | agent | M | yes (not T24.01, T24.03) |
| [T24.03](T24.03-html-preview.md) | HTML code blocks: an inert Preview and View code | T24.02 | agent | M | no |
| [T24.04](T24.04-message-fold-and-row-actions.md) | Juan's long messages fold; row actions: time, Copy message, Scroll to top | T22.17 | agent | M | yes (other E24 tickets) |
| [T24.05](T24.05-thinking.md) | Thinking as a closed "Thought for ‹n› s" row | T22.17 | agent | M | yes (other E24 tickets) |
| [T24.06](T24.06-turn-status-line.md) | The turn status line: Working for, Worked for, Interrupted, Failed, Compacting, Rate limited | T22.17 | agent | M | yes (other E24 tickets) |
| [T24.07](T24.07-tool-lines.md) | Tool lines: icon, verb and target, exit code and time, Show full output, open the file | T22.17 | agent | M | no |
| [T24.08](T24.08-tool-runs-with-counts.md) | Tool runs grouped, with call, failed and interrupted counts | T24.07 | agent | M | no |
| [T24.09](T24.09-diff-cards.md) | Diff cards for each edit, with Copy diff and truncation marks | T24.07 | agent | M | yes (T24.08) |
| [T24.10](T24.10-turn-diff-rollup.md) | Turn diff roll-up: "‹n› changed files" after a turn | T24.09 | agent | M | no |
| [T24.11](T24.11-hide-card-kind.md) | Hide a card kind everywhere, with a toast that says where to turn it back on | T24.10, T22.05, T23.13 | agent | M | yes (not with T23.14, T23.15, T25.20, T26.14: Settings rows) |
| [T24.12](T24.12-todos.md) | Claude's to-do list docked above the box ("To-dos") | T22.17 | agent | M | yes (other E24 tickets) |
| [T24.13](T24.13-background-commands-helper.md) | Background commands in the helper: state, output and Stop | T22.17 | agent | M | no |
| [T24.14](T24.14-background-commands-ui.md) | Background commands in the chat: status, output, Stop one or all | T24.13 | agent | M | no |
| [T24.15](T24.15-subagents-helper.md) | Subagents in the helper: messages, roster, Stop | T22.17 | agent | M | no |
| [T24.16](T24.16-subagents-ui.md) | Subagents strip and sheet | T24.15 | agent | M | no |
| [T24.17](T24.17-compaction-and-clear.md) | Compaction rows and `/clear`: "Context compacted", "Context cleared", the task follows | T22.17 | agent | M | yes (other E24 tickets) |
| [T24.18](T24.18-notice-rows-and-auto-denial.md) | Notice rows with Copy error, Details, Dismiss; the Auto-mode denial row | T22.17 | agent | M | yes (other E24 tickets) |
| [T24.19](T24.19-delivery-state.md) | Delivery state on every message: not confirmed, not sent, Edit, Dismiss | T22.17 | agent | M | yes (other E24 tickets) |
| [T24.20](T24.20-file-links-and-cards.md) | File links and file cards that open the file; "File not found" | T24.07 | agent | M | no |
| [T24.21](T24.21-web-link-preview.md) | Web link preview on hover or focus | T22.17 | agent | M | yes (other E24 tickets) |
| [T24.22](T24.22-images-in-replies.md) | Images in replies: local tiles, remote behind Orca's gate | T26.08 | agent | M | no |
| [T24.23](T24.23-inline-visuals-helper.md) | Inline visuals in the helper: directive, file checks | T22.17 | agent | M | no |
| [T24.24](T24.24-inline-visuals-frame.md) | Inline visuals drawn in a sandboxed frame, source a click away | T24.23, T24.03 | agent | M | no |
| [T24.25](T24.25-reply-to-message.md) | Reply to a message: "Replying to …" strip, quote chip, "Replied to …" | T22.13 | agent | M | yes (other E24 tickets) |
| [T24.26](T24.26-fork-helper.md) | Fork in the helper: a new project session or general conversation up to a turn | T22.17 | agent | M | no |
| [T24.27](T24.27-fork-ui.md) | Fork from this response, `/fork`, "Fork ·" in lists, "Forked from" row | T24.26, T25.05 | agent | M | no |
| [T24.28](T24.28-checkpoints-capture.md) | Git checkpoints: a snapshot per chat turn as hidden refs | T22.10, T22.09 | agent | M | no |
| [T24.29](T24.29-checkpoints-restore-and-cleanup.md) | Git checkpoints: restore with preflight, the busy fences, clean-up | T24.28 | agent | M | no |
| [T24.30](T24.30-rewind-chat.md) | Rewind to here (chat): drop a message and all after it, message back in the box | T22.17, T22.13 | agent | M | no |
| [T24.31](T24.31-rewind-files.md) | "Also rewind workspace files" in the Rewind dialog | T24.29, T24.30 | agent | M | no |

## Batches (2026-12-13)
Juan approved the simplified pipeline: one engineer run per batch, one commit per sub-ticket, every acceptance criterion kept; QA only for batches with UI or board drag. Scope unchanged. Full table: `../../batches.md`.

| Batch | Sub-tickets | Depends on | Pipeline |
| --- | --- | --- | --- |
| B24.01 | T24.01, T24.02, T24.03 | B22.10 | review → QA → merge |
| B24.02 | T24.04, T24.05, T24.06 | B22.10 | review → QA → merge |
| B24.03 | T24.07, T24.08 | B22.10 | review → QA → merge |
| B24.04 | T24.09, T24.10, T24.11 | B22.04, B23.08, B24.03 | review → QA → merge |
| B24.05 | T24.12, T24.17 | B22.10 | review → QA → merge |
| B24.06 | T24.13, T24.14 | B22.10 | review → QA → merge |
| B24.07 | T24.15, T24.16 | B22.10 | review → QA → merge |
| B24.08 | T24.18, T24.19 | B22.10 | review → QA → merge |
| B24.09 | T24.20, T24.21 | B22.10, B24.03 | review → QA → merge |
| B24.10 | T24.23, T24.24 | B22.10, B24.01 | review → QA → merge |
| B24.11 | T24.25, T24.26 | B22.08, B22.10 | review → QA → merge |
| B24.12 | T24.27, T26.25 | B24.11, B25.02 | review → QA → merge |
| B24.13 | T24.28, T24.29 | B22.06 | review → merge (no QA) |
| B24.14 | T24.30, T24.31 | B22.08, B22.10, B24.13 | review → QA → merge |
