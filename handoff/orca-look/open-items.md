# Open items: Orca look

Written 2026-12-13. Owner, and whether it blocks the build of the restyle. Nothing here blocks the kit, tokens or shell tickets.

| # | Item | Owner | Blocks? | Notes |
| --- | --- | --- | --- | --- |
| 1 | DQ-022 Settings layout | Juan | Closed 2026-12-13: A (Orca list plus one pane) | `settings.md` §1 |
| 2 | DQ-023 Confirm before Full access | Juan | Closed 2026-12-13: A (no confirm) | `settings.md` §6 |
| 3 | DQ-024 Title bar | Juan | Closed 2026-12-13: B (Orca's own title bar) | `title-bar.md`. **Tech lead must act:** Electron window options, `setTitleBarOverlay` IPC in preload, static helper pages get the drag strip, re-measure docked cards (T16.22, T16.26) with 36 px less height, update `main.test.ts` and e2e. New tickets, not mine to cut. |
| 4 | CR-V2-11 point `product/` look references at `handoff/orca-look/` | Product owner | No | Not sent (product owner not reachable). |
| 5 | CR-V2-12 list every Settings row each chat-parity item owns (Orca's Chat -> Behavior has inline visuals, link previews, spellcheck, queue behaviour) with defaults | Product owner | No for the shell; yes for the Chat pane | Not sent. I took only auto-continue (CP-75). |
| 6 | CR-V2-13 say voice cleanup, vocabulary and words are not in CP-46 | Product owner | No; yes for the Voice pane | Not sent. |
| 7 | Switch account only on the limit card (CP-76); no entry in the session menu | Product owner | No | Noted, not a CR: CP-76 says "on a limit". Ask if Juan wants it elsewhere. |
| 8 | TR-049 (accounts design) | Designer | **Answered 2026-12-13**: `accounts.md`. T21.06, T21.07, T21.08, T21.13 unblocked on the design side; they still wait on the product owner's C-ACC copy (TR-048) where `accounts.md` marks a string *(placeholder)*. | Product owner: confirm usage thresholds 80 / 90 / 100 (Orca's) and replace placeholders. |
| 9 | Keybindings for chat text size (Ctrl/Cmd +, -, 0) and Electron zoom accelerators | Tech lead | No | Technical fact I could not confirm. |
| 10 | `dialog.tsx` supports `role="alertdialog"` and a described-by | Tech lead | No | Confirm when copying. |
| 11 | Dictation pill ARIA (`DictationIndicator.tsx`) read when copying; add the text state if missing | Tech lead / QA | No | I did not read its markup. |
| 12 | Rendered check: 360 and 320 px per screen, axe per state, 44 px on coarse, keyboard drag on the new board | QA | Acceptance | No browser was run for this handoff. |
| 13 | Third-party notices for Radix, lucide, sonner, cva, tailwind-merge, tw-animate-css | Tech lead | No | ADR-019. |
| 14 | Closed by this change: DS bundle risks (`:has()` stays), helper pages inline `bundle.css` (now Orca variables), v2 risk 5 (Menu focus) moves to Radix | Designer | n/a | |
