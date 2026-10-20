# ADR-007 · Deep links and the OS opener, with fallbacks for the failures we can detect
Status: accepted · 2026-10-19 · Expertise: local runtime (Windows), AI engineering (Claude desktop)

## Context
- The `claude://` links (`code/new`, `claude.ai/epitaxy/<local_id>`, `resume?session=`) are undocumented (R-CL-43, handoff open item 11).
- `rundll32 url.dll,FileProtocolHandler` gives no signal that the link worked.
- The product owner accepted TR-001 on 2026-10-19.

## Decision
- **`host/opener.ts`:**
  - Windows: `rundll32 url.dll,FileProtocolHandler <target>`, detached, no stdio, with its `error` event handled (R-OS-20, R-OS-21).
  - Tests: with `CC_OPENER_LOG` set, it appends `{target, at}` to that file instead of opening anything.
- **`claude/deeplinks.ts`:**
  - Builds each URL with `encodeURIComponent`.
  - Caps the prompt at 14,000 characters and adds the cut note (R-OS-24).
  - Checks at most once a minute that a `claude` URL handler is registered (`reg query HKCU\Software\Classes\claude /ve`, then HKLM).
- **What counts as a failure:** no handler registered, or the opener's `error` event fired.
  - Opening or resuming a conversation falls back to `claude --resume <id>` in a terminal in the session's folder, with the toast "Opened in a terminal because Claude desktop didn't respond".
  - A new launch shows "Couldn't start Claude: ‹reason›", and the task stays Pending.
- **Terminal:** `host/terminal.ts` tries `wt.exe -d <folder> <argv>`, then `cmd.exe /c start "" cmd.exe /k <argv>`. A launch counts only if the process is still alive after 120 ms, and the final error names what was tried (R-OS-30 to R-OS-33).

## Consequences
- If a link opens the app at the wrong place, that can't be detected, so there is no automatic fallback (accepted in TR-001). The 2-minute Try again covers launches that never start.
- Each link type needs a manual check with Juan (T13.04).
