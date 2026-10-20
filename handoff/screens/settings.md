# Settings

- **Artboards:** "Settings" (Tweak `cliMissing`), "More dialogs and command bar states" (Remove hooks).
- **Requirements:** product/screens/settings.md (AC 1 to 8), flows/install-claude-hooks.md, R-OS-1 to R-OS-6, R-OS-30, R-OS-31, R-NB-1, Q-007, Q-017, Q-040 to Q-045, CR-001.

## Components in order
1. AppShell + Sidebar (active `settings`). Status lines link here, at `#machine`.
2. **PageHeader**: "Settings", meta "Saved on this computer in data/.", no actions. Content max 840px.
3. Warning **Banner** when the CLI is missing: "Claude CLI not found. Starting tasks in Claude and the Weekly sync Assistant won't work until it is installed. Install Claude Code, then press Check again."
4. Cards, each a `section` with an `h2`:
   1. **Machine** (`#machine`), with **Check again** in the heading row. A `dl` of rows (label | state + path):
      - Claude CLI, Claude CLI home, Claude desktop app data ("Not installed" is neutral), Terminal, Command Center data, Google Calendar, Claude Code hooks.
      - The state is always a word plus a dot: Found, Not found + the reason, Can't read + the reason, Installed / Not installed / Can't install.
      - Rows set by an environment variable say "Set by CC_…".
      - Footnote about restarting.
   2. **Opening things**:
      - Segmented "Open in Claude uses" (Claude desktop app / A terminal), with the caption "For background runs and general conversations. Conversations started in the Claude desktop app always open there." (CR-001).
      - Field Terminal (Select; disabled with "Set by CC_TERMINAL" when the variable is set).
   3. **Claude**:
      - Background runs: "Accept edits" explained, plus the list of projects that allow commands (links to their Context tab; "No project allows commands." when none).
      - Claude Code hooks row: state, path, and **Remove hooks** or **Install hooks**. Remove opens a confirmation; the result is a toast.
      - **Windows notifications** row (TR-002): On; Off with **Turn on notifications** (secondary), whose click shows the browser prompt; Blocked with "Blocked in the browser's site settings. Allow notifications for this site there, then come back." and no button. Caption "Shown while Command Center is open in a browser tab." (linked with aria-describedby). Re-check the permission when the tab regains focus. Nothing prompts on its own. Artboard Tweak: notifications.
   4. **Claude model** (Q-052, Q-053, CR-017):
      - Caption: "Used by the Weekly sync Assistant, the command bar and the calendar refresh."
      - Field Model: the same Select with the three options and approximate costs (per Assistant message). The Select is described by the caption and the cost line.
      - Read-only cost line under the field (caption, mono): "Last 7 days: $1.84 across 212 calls · Assistant 31 · command bar 40 · calendar 141." With no calls: "No Claude calls in the last 7 days."
      - It counts only Command Center's own `claude -p` calls, never Juan's sessions. Rolling 7 days, computed when Settings opens; no toast.
      - Artboard Tweak: claudeCalls.
   5. **Appearance**: Segmented Theme (System / Light / Dark) with the caption.
5. Saving: each control saves on change. A "Saved" caption (check icon, `role="status"`) shows by the section heading for 2 seconds. No toast, except for installing or removing hooks.

## States
- Loading: section cards with skeleton rows.
- Something missing: that row reads Not found with the reason (and the banner for the CLI).
- 409: info toast; the controls show the newer values.
- Narrow: one column; Segmented fills the width under 400px.

## Keyboard path
Check again → Open in Claude uses (arrow keys) → Terminal → project links → Remove hooks → Model (Claude model) → Theme (arrow keys).
