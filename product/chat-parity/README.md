# Chat parity with Orca (v2)

Status: written 2026-12-13 by the product owner; updated the same day with Juan's answers Q-076 to Q-089 (`../decisions.md`). Inventory and requirements complete. Juan answered Q-090 to Q-093 the same day; no question is open.

## The decisions (Juan, 2026-12-13)
- **Full parity.** Claude conversations have every feature of Orca's native chat and look pretty much the same.
- **Copy, do not invent.** Each feature is built by copying or adapting Orca's own components, hooks and behaviour, with Orca's look, layout, states and copy. A requirement here says "match Orca at ‹path›" plus only the deltas our model needs (tasks, projects, accounts per project from E21).
- **The v2 release waits for all of it** (Q-087 A: "I want everything I asked for the next release"), and for E21. Every item here is required for that release; the Must, Should and Could labels below are build order only.
- **Orca's plumbing comes in wholesale** (Q-076 A): Orca's zustand store, a `window.api`-style bridge and Orca's transcript model, fed from our background helper through one adapter.
- **The whole app takes Orca's look** (Q-077 C), not only the chat: Orca's components, tokens, icons and type on every screen. Layouts and behaviour stay ours; every screen is redrawn with Orca's components, tokens, icons and type, including screens Orca has no counterpart for (Q-090 A).
- **Orca's editor** (Q-078 A): Tiptap 3 and Orca's composer.
- **Words** (Q-089 A): Orca's English for everything new; words Juan settled stay where they already exist; "Orca" becomes "Command Center" or is dropped, "the agent" becomes "Claude".
- Out of scope still: multi-agent, worktrees, remote hosts, mobile, telemetry, update channels and localization, unless a chat feature depends on them.
- **Licence (ADR-019).** Each copied or adapted file starts with `// Adapted from stablyai/orca (MIT), commit 521097c8, <path>`. `THIRD_PARTY_NOTICES.md` carries Orca's MIT licence plus the licences of the libraries the copy brings in (Tiptap MIT, Shiki MIT, KaTeX MIT, lucide ISC, Radix MIT, zustand MIT, @tanstack/react-virtual MIT, `@pierre/diffs`, `diff` BSD-3-Clause, `transcribe-cpp`; the tech lead checks each). The word "Orca" never shows in our UI.

## Earlier decisions these answers reverse
| Earlier decision or rule | Reversed by | Now |
| --- | --- | --- |
| ADR-019: v2 "kept lean"; not taken: Orca's store, bridge, checkpointing | Full parity, Q-076 A, Q-081 C | Orca's chat stack and its Git checkpoints come in |
| TQ-016 A (2026-11-18): never offer "skip all permissions" | Q-079 B | Full access in the chat's permission picker only (Q-093 A) |
| "Command Center never sends at a time of its own choosing" (`../v2/screens/session-view.md`, from Q-069 C) | Q-082 B | Auto-continue at a usage-limit reset, on by default, cancellable |
| TQ-029 A (2026-12-13): a session's account is fixed at creation | Q-083 B | Except Switch account, by hand, which moves the session and copies its conversation |
| "No Git details on project surfaces" (`../README.md` settled list) | Q-081 C | Except Rewind: its file option, Orca's Git messages in the chat, and hidden snapshot refs written into the project's repository (Q-092 A) |
| The CC design system as the source of the app's look; the redesign mockups as the screens' reference | Q-077 C, Q-090 A | Orca's look on every screen; our layouts and behaviour kept |
| Images not fetched and raw HTML kept as text in replies (`command-center/src/features/session/ChatItems.tsx`; a build choice, not Juan's) | Q-084 A | Orca's images with its remote gate; HTML in an inert frame |

What stays: one session per task (`../v2/sessions.md` rule 1; forks are separate sessions, Q-080 A); no branch, pull-request or GitHub details (CP-29, CP-56, CP-98 stay Out); general conversations stay read-only (no Full access there, R-CL-41); the paused-message rules except the reset (Q-069 C to Q-075).

## Source
- Orca main at 521097c8, read only: `src/renderer/src/components/native-chat/` (1,037 source files, about 134,000 lines without tests), `src/shared/native-chat/` (258 files, 32,000 lines), `src/main/claude/` (261 files, 36,000 lines), `src/main/native-chat/` (1,158 files, 163,000 lines). Paths in this folder are relative to `native-chat/` unless they start with `src/`.
- English copy: `src/renderer/src/i18n/locales/en.json`, keys `components.native-chat.*` (2,023 strings).
- Ours: `command-center/src/features/session/` and `features/claude/` (about 2,900 lines), `src/ds/`, `shared/chat.ts`, `server/claude/sdk/normalize.ts`; requirements in `../v2/`.

## How big this is
100 user-visible features (`inventory.md`): Have 8 · Partial 27 · Missing 50 · Out 15. The 77 partial and missing come to 24 S, 36 M and 17 L, before the whole-app restyle (Q-077 C), which touches every screen and is sized by the designer and tech lead. Our Agent SDK (0.3.318) already has the Claude calls most features need; the bulk of the work is bringing Orca's renderer stack in (`stack.md`) and feeding it from our helper.

## Files
| File | What it covers | Status |
| --- | --- | --- |
| `inventory.md` | Every Orca chat feature: one line, Orca path, ours, Orca stack it needs, cost | complete |
| `stack.md` | What Orca's chat code depends on, whether we have it, what comes in (Q-076 A, Q-078 A) | complete |
| `transcript.md` | CP-01 to CP-30 | written |
| `requests.md` | CP-32 to CP-37 | written |
| `composer.md` | CP-39 to CP-55 | written |
| `queue-viewport-media.md` | CP-59 to CP-73 | written |
| `usage-mcp-session.md` | CP-74 to CP-87 | written |

## Rules for every item
- **Look**: Orca's, on Orca's tokens and components (Q-077 C), light and dark.
- **Copy**: Orca's English for new strings (Q-089 A); settled strings stay (C-CHAT-3, C-CHAT-7 except its retry sentence, C-CHAT-14, C-CHAT-22, v1 activity wording, Remove, Auto). New strings get a C-… ID in `../v2/copy.md` when the ticket is cut.
- **Accessibility**: Orca's (live regions, focus return, accessible names per component); our floor still holds (WCAG 2.2 AA contrast, 44 px targets on touch, reduced motion: Orca's fades and paced reveal turn off).
