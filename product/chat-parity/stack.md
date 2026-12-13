# What copying Orca's chat brings with it

Orca 521097c8 against our v2 at 21cee939. Product view only; the tech lead decides how. Juan accepted the dependency and architecture changes on 2026-12-13 (Q-076 A, Q-077 C, Q-078 A, Q-081 C, Q-085 A).

## Orca's chat code leans on
| Piece | In Orca | Used by the chat | We have it? |
| --- | --- | --- | --- |
| App store | zustand 5 (`useAppStore`, `src/renderer/src/store/`) | 117 chat files read it (settings, tabs, sessions, appearance, drafts) | No. We keep state in the helper and read it over HTTP and SSE (`src/data/`); the page uses React state and our cache. |
| Main-process bridge | Electron IPC through `window.api` | 56 chat files (clipboard, files, link preview, images, attachments, find, speech) | No. Our renderer talks to the background helper over HTTP, SSE and a WebSocket; Electron main only owns the window and tray. |
| Transcript model | `src/shared/native-chat/` (258 files: `transcript`, `input`, `tools`, `attachments`, `media`, `visuals`, `find`) and `src/main/native-chat/` (1,158 files) projecting the SDK stream into rows | Nearly every row and the composer | No. Ours is `shared/chat.ts` `ChatItem` (9 kinds) from `server/claude/sdk/normalize.ts`, which drops thinking, subagents, tool output and images. |
| UI primitives | shadcn "new-york-v4" on `radix-ui` 1.6, `class-variance-authority`, `tailwind-merge`, lucide icons | 144 files import `@/components/ui/*` (button 93, tooltip 81, dropdown-menu 19, dialog 9, popover 7, collapsible 6, …) | No. Our design system `src/ds/` (atoms, molecules, organisms; CC tokens) has Button, Menu, Combobox, Tabs, Segmented, Toast and its own icons. Tailwind 4 is installed. |
| Editor | Tiptap 3 (`@tiptap/react`, starter-kit, markdown, link, image, table, code-block, mathematics, placeholder) | 37 composer files | No. Our message box is a textarea. |
| Code and diffs | Shiki 4, `@pierre/diffs`, `@pierre/highlights`, `diff` 9 | Code blocks, diff cards, turn roll-up | No. |
| Markdown extras | `react-markdown` 10 (have), `remark-gfm` (have), `remark-math`, `rehype-katex`, KaTeX, `rehype-raw`, `rehype-sanitize`, `dompurify` | Math, sanitized HTML, inline visuals | Partly: react-markdown and remark-gfm only. |
| Lists | `@tanstack/react-virtual` | Long transcripts, find, tool runs | No. |
| Drag | `@dnd-kit/core`, `@dnd-kit/sortable` | Queue reorder | Yes (boards). |
| Toasts | `sonner` | Copy confirmations, card-hidden toast | No; our Toast molecule. |
| Words | `t(key, English fallback)` in 318 chat files; catalogs in `src/renderer/src/i18n/locales/` | Every string | No localization (left out by ADR-019). |
| Speech | `src/main/speech/` (model downloads, local models, OpenAI transcription client) | Dictation | No. |
| Agent SDK | `@anthropic-ai/claude-agent-sdk` 0.3.330 in Electron main, through `src/main/claude/sdk-transport/` and `structured/` | All Claude chats | Yes, 0.3.318 in the helper. It has the calls parity needs (`supportedCommands`, `mcpServerStatus`, `reconnectMcpServer`, `toggleMcpServer`, `getContextUsage`, `forkSession`, `resumeSessionAt`, `enableFileCheckpointing`, `rewindFiles`, `promptSuggestions`, `setMaxThinkingTokens`, `streamInput`, `applyFlagSettings`). |

## What comes in (Juan's answers, 2026-12-13)
1. **Store, bridge and transcript model (Q-076 A, wholesale).** Orca's zustand store, a `window.api`-style bridge and Orca's transcript model (`src/shared/native-chat/`, the parts of `src/main/native-chat/` that project the SDK stream) come in, fed from our background helper through one adapter. The helper's normalizer must pass what it drops today (thinking, tool output, diffs, subagents, images, compaction, to-dos, background tasks). The helper stays the owner of sessions (background sessions, TQ-012 B); the bridge reaches it, not Electron main.
2. **Look (Q-077 C).** shadcn on Tailwind, Radix, lucide and Orca's tokens become the app's look on every screen, replacing the CC design system's look. Our layouts stay; screens Orca lacks are redrawn with Orca's components (Q-090 A).
3. **Editor (Q-078 A).** Tiptap 3 and Orca's composer.
4. **Git checkpoints (Q-081 C).** `src/main/native-chat/checkpoints/` (Git snapshots per turn as hidden refs, clean-up, LFS and attribute guards). Snapshots are hidden refs in the project's own repository (Q-092 A), namespace named for Command Center. Needs Git on the computer and a Git folder; otherwise only the chat rewinds.
5. **Speech (Q-085 A).** `src/main/speech/` and `src/renderer/src/components/dictation/`: model download and cache, the native `transcribe-cpp` module (built per platform: Windows, Apple Silicon), an OpenAI-compatible transcription client and its key store. Both sources, local by default (Q-091 A).

## For the tech lead (not Juan's call; listed so nothing is lost)
- Orca's `t()` calls: localization stays out, so a `t()` that returns the English fallback (keeps the wholesale copy unchanged and re-syncs small), with Q-089 A's substitutions.
- Orca's code blocks marked `@protected-copy` keep their words.
- Re-sync rule: each adapted file names commit 521097c8; a later Orca update is a new decision, not an automatic pull.
- Our helper normalizes at 50 ms batches (`ChatMessage`); Orca's paced reveal (CP-03) assumes it draws text itself.
