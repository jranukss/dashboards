# Kbd (atom)
Status: reviewed.

- **Purpose:** show a keyboard key in shortcut hints.
- **Where it appears:** CommandTrigger (Ctrl K), command bar (Esc, Enter), composer send hints, the CLAUDE.md editor (Ctrl S).
- **Content and data:** key text with Windows names ("Ctrl", never Mac symbols).
- **Behavior:** not interactive.
- **States:** default; light and dark. Others n/a.
- **Rules:** not for code or file names (use Tag with `mono`).
- **Accessibility:** rendered as `<kbd>`.
- **Acceptance criteria:**
  1. Given a composer hint, then it names the key that actually sends (Q-029).
  2. Given Windows, then no Mac key symbols appear (negative).
- **Priority:** Should.
- **Questions (decided):** Q-029.
