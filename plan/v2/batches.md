# v2 batches

Written 2026-12-13 (tech lead) after Juan approved the simplified pipeline (`plan/README.md` "Simplified pipeline"): small tickets are grouped into **batches**; one engineer run builds a batch, **one commit per sub-ticket**, in the listed order. **Scope is unchanged** (Juan): every sub-ticket keeps all its acceptance criteria and its test plan, and the v2 release still waits for E21, E22 to E26 and the Orca look.

- A batch moves through the pipeline as one unit; each sub-ticket file carries `batch:` and the same status. The ticket files stay the source of truth; this table is rebuilt from them.
- **Pipeline per batch:** with UI or touching board drag → code review, QA, then Juan / merge; otherwise → code review, then merge (no QA). With Juan → as the ticket says.
- Batch dependencies = the sub-tickets' dependencies outside the batch, named by their batch.
- Agents do not edit plan files; the main thread records status from their replies; the tech lead rebuilds `STATUS.md` and this file from the ticket files.

Totals: **66 batches** (53 with QA, 10 review only, 3 with Juan), 132 sub-tickets, 123 size units (S = 0.5, M = 1).

| Batch | What | Sub-tickets (commit order) | Depends on | Pipeline | Units | Status |
| --- | --- | --- | --- | --- | --- | --- |
| B19.01 | Test hardening: e2e flake hunt and the unit tests that fail under load | T19.07, T19.09 | none | review → merge (no QA) | 2 | todo |
| B19.02 | `npm run verify` runs every step; vitest Module.load stack trace; spawn.ts line endings | T19.08 | none | review → merge (no QA) | 0.5 | todo |
| B21.01 | Hooks in every home; events and transcripts map back | T21.04 | T21.02, T21.03 | review → QA → merge | 1 | in-progress |
| B21.02 | Sign in an account (helper side) | T21.05 | T21.01 | review → merge (no QA) | 1 | in-progress |
| B21.03 | Usage limits read the Orca way | T21.12 | T21.03 | review → merge (no QA) | 1 | todo |
| B21.04 | Settings → Accounts and the project's account row | T21.06, T21.07 | B21.02, B22.03, B23.07, B23.08, T21.03 | review → QA → merge | 1.5 | todo |
| B21.05 | Account labels and badges, usage chips | T21.08, T21.13 | B21.03, B21.04, B23.06, B23.07 | review → QA → merge (touches board drag) | 2 | todo |
| B21.06 | Real-account acceptance on Windows (with Juan) | T21.10 | B21.01, B21.05 | with Juan | 0.5 | todo |
| B21.07 | macOS accounts and Keychain (with Juan) | T21.09 | B21.02, B21.03, B21.04, B21.05, T19.02 | with Juan | 0.5 | todo |
| B22.01 | Spike: cut Orca's chat | T22.01 | none | review → merge (no QA) | 1 | in-progress |
| B22.02 | Vendored tree, dependencies, notices, words | T22.02, T22.03 | B22.01 | review → merge (no QA) | 1.5 | todo |
| B22.03 | Orca's UI kit and tokens (scoped) | T22.04 | B22.02 | review → QA → merge | 1 | todo |
| B22.04 | Store (schema v7) and the window.api bridge | T22.05, T22.06 | B22.02, T21.01 | review → QA → merge | 2 | todo |
| B22.05 | Helper passes everything; live journal | T22.07, T22.08 | B21.03, B22.01, B22.04 | review → merge (no QA) | 2 | todo |
| B22.06 | Durable journal; adapter send, stop, status | T22.09, T22.10 | B22.05 | review → merge (no QA) | 2 | todo |
| B22.07 | Adapter queue, requests, options; Orca's surface behind a flag | T22.11, T22.12 | B22.03, B22.04, B22.06 | review → QA → merge | 2 | todo |
| B22.08 | Composer editor core | T22.13 | B22.07 | review → QA → merge | 1 | todo |
| B22.09 | Permission, question and plan cards | T22.14, T22.15, T22.16 | B22.07 | review → QA → merge | 2.5 | todo |
| B22.10 | The swap to Orca's chat | T22.17 | B22.08, B22.09 | review → QA → merge | 1 | todo |
| B23.01 | e2e selectors by role and name | T23.01, T23.02 | none | review → QA → merge | 2 | todo |
| B23.02 | Tokens and atoms | T23.03, T23.04 | B22.03 | review → QA → merge (touches board drag) | 2 | todo |
| B23.03 | Menus, dialogs, toasts (Move menu) | T23.05 | B23.02 | review → QA → merge (touches board drag) | 1 | todo |
| B23.04 | Shell, Orca title bar, heights | T23.06, T23.07, T23.08 | B23.03 | review → QA → merge (touches board drag) | 2.5 | todo |
| B23.05 | Home and the other pages | T23.09, T23.16 | B23.04 | review → QA → merge | 2 | todo |
| B23.06 | Board, cards and drag | T23.10 | B23.04 | review → QA → merge (touches board drag) | 1 | todo |
| B23.07 | Drawer and project pages | T23.11, T23.12 | B23.04 | review → QA → merge | 2 | todo |
| B23.08 | Settings: layout, Appearance, Machine and Claude | T23.13, T23.14, T23.15 | B22.04, B23.03 | review → QA → merge | 2.5 | todo |
| B23.09 | Session chrome, terminal frame, helper pages | T23.17, T23.18 | B22.10, B23.02, B23.04 | review → QA → merge | 1.5 | todo |
| B23.10 | Look sweep | T23.19 | B23.04, B23.05, B23.06, B23.07, B23.08, B23.09 | review → QA → merge | 0.5 | todo |
| B24.01 | Markdown, math, paced streaming, code blocks, HTML preview | T24.01, T24.02, T24.03 | B22.10 | review → QA → merge | 3 | todo |
| B24.02 | Message fold and row actions, thinking, turn status line | T24.04, T24.05, T24.06 | B22.10 | review → QA → merge | 3 | todo |
| B24.03 | Tool lines and tool runs | T24.07, T24.08 | B22.10 | review → QA → merge | 2 | todo |
| B24.04 | Diff cards, turn roll-up, hide a card kind | T24.09, T24.10, T24.11 | B22.04, B23.08, B24.03 | review → QA → merge | 3 | todo |
| B24.05 | To-dos; compaction and /clear | T24.12, T24.17 | B22.10 | review → QA → merge | 2 | todo |
| B24.06 | Background commands | T24.13, T24.14 | B22.10 | review → QA → merge | 2 | todo |
| B24.07 | Subagents | T24.15, T24.16 | B22.10 | review → QA → merge | 2 | todo |
| B24.08 | Notice rows, Auto denial, delivery state | T24.18, T24.19 | B22.10 | review → QA → merge | 2 | todo |
| B24.09 | File links and web link preview | T24.20, T24.21 | B22.10, B24.03 | review → QA → merge | 2 | todo |
| B24.10 | Inline visuals | T24.23, T24.24 | B22.10, B24.01 | review → QA → merge | 2 | todo |
| B24.11 | Reply to a message; fork in the helper | T24.25, T24.26 | B22.08, B22.10 | review → QA → merge | 2 | todo |
| B24.12 | Fork UI and /resume with Session History | T24.27, T26.25 | B24.11, B25.02 | review → QA → merge | 2 | todo |
| B24.13 | Git checkpoints: capture, restore, clean-up | T24.28, T24.29 | B22.06 | review → merge (no QA) | 2 | todo |
| B24.14 | Rewind: chat and files | T24.30, T24.31 | B22.08, B22.10, B24.13 | review → QA → merge | 2 | todo |
| B25.01 | Code-fence language; primary button, hints, notices | T25.01, T25.02 | B22.08 | review → QA → merge | 1.5 | todo |
| B25.02 | @ mentions, command catalog, / menu | T25.03, T25.04, T25.05 | B22.08, B22.10 | review → QA → merge | 3 | todo |
| B25.03 | Skills; context ring | T25.06, T25.13 | B22.10, B25.02 | review → QA → merge | 2 | todo |
| B25.04 | Attachments | T25.07, T25.08 | B22.09, B22.10 | review → QA → merge | 2 | todo |
| B25.05 | Prompt suggestion, permission picker with Full access, model and effort | T25.10, T25.11, T25.12 | B22.08, B22.10, T21.03 | review → QA → merge | 3 | todo |
| B25.06 | Goal mode | T25.14, T25.15 | B22.10, B25.02 | review → QA → merge | 2 | todo |
| B25.07 | Side chat | T25.16, T25.17 | B24.11, B25.02 | review → QA → merge | 2 | todo |
| B25.08 | Dictation engines: local and cloud | T25.18, T25.19 | B22.04 | review → merge (no QA) | 2 | todo |
| B25.09 | Settings → Voice and the mic | T25.20, T25.21 | B22.08, B23.08, B25.08 | review → QA → merge | 2 | todo |
| B25.10 | Trust this folder; sign-in requested by a tool | T25.22, T25.23 | B22.09 | review → QA → merge | 1.5 | todo |
| B25.11 | Steer, interrupt and send, reorder the queue | T25.24, T25.25, T25.26 | B22.10, B25.01 | review → QA → merge | 2.5 | todo |
| B26.01 | Find in chat and long chats | T26.01, T26.02, T26.03 | B22.10 | review → QA → merge | 3 | todo |
| B26.02 | New marker, rail, Add to chat | T26.04, T26.05, T26.06 | B22.08, B22.10 | review → QA → merge | 2.5 | todo |
| B26.03 | Chat settings button, Copy session ID; right-click menu | T26.24, T26.07 | B23.08, B24.09, B24.11, B24.12, B24.14 | review → QA → merge | 1.5 | todo |
| B26.04 | Image tiles, gallery, image menu; images in replies | T26.08, T26.09, T24.22 | B22.10 | review → QA → merge | 2.5 | todo |
| B26.05 | Text and file preview; pasted text pill | T26.10, T25.09 | B22.08, B22.10 | review → QA → merge | 2 | todo |
| B26.06 | Notes on images and video | T26.11, T26.12 | B25.04, B26.04 | review → QA → merge | 2 | todo |
| B26.07 | Usage-limit card, auto-continue, continue after interruption | T26.13, T26.14, T26.18 | B21.03, B22.10, B23.08 | review → QA → merge | 2.5 | todo |
| B26.08 | Switch account; /usage | T26.15, T26.16, T26.17 | B21.02, B21.03, B21.04, B25.02, B26.07, T21.03 | review → QA → merge | 3 | todo |
| B26.09 | MCP tray | T26.19, T26.20 | B22.10, B25.02 | review → QA → merge | 2 | todo |
| B26.10 | MCP apps | T26.21, T26.22 | B24.01, B26.09 | review → QA → merge | 2 | todo |
| B26.11 | Sign-in and install rows; automatic title | T26.23, T26.26 | B21.02, B22.10 | review → QA → merge | 2 | todo |
| B26.12 | Chat parity acceptance (with Juan) | T26.27 | B22.10, B23.10, B24.01, B24.02, B24.03, B24.04, B24.05, B24.06, B24.07, B24.08, B24.09, B24.10, B24.12, B24.14, B25.01, B25.03, B25.05, B25.06, B25.07, B25.09, B25.10, B25.11, B26.01, B26.02, B26.03, B26.04, B26.05, B26.06, B26.07, B26.08, B26.09, B26.10, B26.11 | with Juan | 0.5 | todo |
