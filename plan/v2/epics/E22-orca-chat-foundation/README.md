# E22 · Orca's chat in the app (foundation and the swap)

Status: todo · created 2026-12-13 (tech lead) from Juan's chat-parity decisions (Q-076 to Q-093, `product/decisions.md`), `product/chat-parity/`. The v2 release waits for this epic (Q-087 A).

## Goal and what Juan can verify when it is done
Every Claude chat in Command Center is Orca's chat, fed by our background helper, with everything the old chat did still working: queue and paused rows, docked permission, question and plan cards in Orca's design, Orca's rich message box, history that survives a helper restart.

## Design
ADR-023 (Orca's chat stack: vendored tree, store, bridge, adapter, journal), ADR-024 (Orca's look), ADR-025 (Git checkpoints), ADR-019 and ADR-022 as amended; architecture §12. Orca is reading material at 521097c8 (upstream 58442480 touched none of the chat, accounts or rate-limit code); each ticket re-checks its files before it starts.

## Order
- Spike T22.01 first: it measures the cut and proves `node:sqlite` in the helper; the tech lead folds its findings into T22.02 to T22.12 before they start.
- Then T22.02 (vendor tree, all new dependencies, notices) → T22.03 (words) → T22.04 (kit) and, in parallel, T22.06 (bridge) and T22.07 (helper passes everything; after T21.12).
- T22.05 (store, schema v7) after T21.01 (done) and T22.03; T22.08 → T22.09 (journal) → T22.10 → T22.11 (adapter) are the helper chain.
- T22.12 mounts Orca's surface behind a flag; T22.13, T22.14, T22.15 in parallel; T22.16; then T22.17 swaps it in and deletes the old chat view. Every E24 to E26 feature ticket starts after T22.17 (a few after T22.13).

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T22.01](T22.01-spike-cut-orca-chat.md) | Spike: cut Orca's chat out of its app (import walk, stubs, node:sqlite in the helper, SDK pin, a fake conversation on Orca's surface) | none | agent | M | yes (research only; any ticket) |
| [T22.02](T22.02-vendor-tree-and-dependencies.md) | The vendored Orca tree, its build settings, the new dependencies and THIRD_PARTY_NOTICES.md | T22.01 | agent | M | no |
| [T22.03](T22.03-words-t-returns-english.md) | Orca's words: `t()` returns English with Command Center's substitutions and our settled strings | T22.02 | agent | S | yes (T22.06, T22.07) |
| [T22.04](T22.04-orca-ui-kit-and-tokens.md) | Orca's UI kit (shadcn on Radix, lucide) and its tokens, scoped to Orca's components | T22.02, T22.03 | agent | M | yes (T22.06, T22.07) |
| [T22.05](T22.05-orca-store-cut-to-chat.md) | Orca's zustand store, cut to the chat, with chat settings kept by the helper (schema v7) | T22.02, T22.03, T21.01 | agent | M | no |
| [T22.06](T22.06-window-api-bridge.md) | The `window.api` bridge: one RPC endpoint, one multiplexed stream, and Electron-only calls through preload groups | T22.02 | agent | M | yes (T22.03, T22.04, T22.07) |
| [T22.07](T22.07-helper-passes-everything.md) | The helper passes every SDK message to the adapter, and the fake SDK gets one-file scenarios for parity | T22.01, T21.12 | agent | M | yes (T22.03, T22.04, T22.06) |
| [T22.08](T22.08-journal-translation-live.md) | Orca's journal translation in the helper, served live on `agentSession.subscribe` | T22.06, T22.07 | agent | M | no |
| [T22.09](T22.09-durable-journal-and-history.md) | The chat journal is kept in `chat-journal.sqlite`, and older conversations are imported from Claude's transcript | T22.08 | agent | M | no |
| [T22.10](T22.10-adapter-send-stop-status.md) | The adapter serves send, stop, status and the feature seams (`withQuery`, `onTurn`, `relaunch`) | T22.08 | agent | M | no |
| [T22.11](T22.11-adapter-queue-requests-options.md) | The adapter serves the queue, permission and question answers, and session options | T22.10 | agent | M | no |
| [T22.12](T22.12-orca-surface-on-session-page.md) | Orca's chat surface on the session page, behind a flag, under our header and rules | T22.04, T22.05, T22.09, T22.11 | agent | M | no |
| [T22.13](T22.13-composer-editor-core.md) | Orca's composer with the Tiptap editor: type, send, queue, drafts and disabled reasons | T22.12 | agent | M | no |
| [T22.14](T22.14-permission-card.md) | The permission card, Orca's way | T22.12 | agent | M | yes (T22.13, T22.15) |
| [T22.15](T22.15-question-card.md) | The question card, Orca's way | T22.12 | agent | M | yes (T22.13, T22.14) |
| [T22.16](T22.16-plan-card.md) | The plan card: approve, "Send and keep planning", or tell Claude what to change | T22.14 | agent | S | no |
| [T22.17](T22.17-swap-to-orca-surface.md) | Orca's chat becomes the session page; the old chat view is removed | T22.13, T22.14, T22.15, T22.16 | agent | M | no |

## Batches (2026-12-13)
Juan approved the simplified pipeline: one engineer run per batch, one commit per sub-ticket, every acceptance criterion kept; QA only for batches with UI or board drag. Scope unchanged. Full table: `../../batches.md`.

| Batch | Sub-tickets | Depends on | Pipeline |
| --- | --- | --- | --- |
| B22.01 | T22.01 | none | review → merge (no QA) |
| B22.02 | T22.02, T22.03 | B22.01 | review → merge (no QA) |
| B22.03 | T22.04 | B22.02 | review → QA → merge |
| B22.04 | T22.05, T22.06 | B22.02, T21.01 | review → QA → merge |
| B22.05 | T22.07, T22.08 | B21.03, B22.01, B22.04 | review → merge (no QA) |
| B22.06 | T22.09, T22.10 | B22.05 | review → merge (no QA) |
| B22.07 | T22.11, T22.12 | B22.03, B22.04, B22.06 | review → QA → merge |
| B22.08 | T22.13 | B22.07 | review → QA → merge |
| B22.09 | T22.14, T22.15, T22.16 | B22.07 | review → QA → merge |
| B22.10 | T22.17 | B22.08, B22.09 | review → QA → merge |
