# TextArea (atom)
Status: reviewed.

- **Purpose:** a multi-line input for details, CLAUDE.md, replies, instructions and notes.
- **Where it appears:** Add task Details, drawer Details and reply box, the Context CLAUDE.md editor, New project instructions, Assistant instructions, the note editor.
- **Content and data:** grows with its content up to about 12 lines in dialogs and the drawer (full height in the CLAUDE.md editor), then scrolls. No hard limit on details; the Claude prompt is capped (R-OS-24).
- **Behavior:** typing; the send key in reply boxes follows Q-029; Ctrl+S saves in the CLAUDE.md editor.
- **States:** default, hover, focus, disabled, invalid, read-only (archived), overflow (scrolls inside), light and dark. Loading, live, empty: n/a.
- **Rules:** never for one-line values; always labelled (visible, or visually hidden when a heading names it).
- **Accessibility:** labelled; 3:1 border; visible focus.
- **Acceptance criteria:**
  1. Given 40 lines of details, then the drawer TextArea scrolls inside and the drawer footer stays visible.
  2. Given an archived project, then none of its TextAreas can be edited (negative).
- **Priority:** Must.
- **Questions (decided):** Q-013, Q-029.
