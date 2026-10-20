# ADR-008 · Browse opens the native Windows folder dialog through PowerShell
Status: accepted · 2026-10-19 · Expertise: local runtime (Windows), frontend platform limits

## Context
- R-PROJ-4 needs "a real folder browser". This is handoff open item 9, and the ux-designer accepted TR-003 with copy changes.
- A web page can't learn an absolute folder path:
  - `showDirectoryPicker()` returns a handle without a path;
  - `<input webkitdirectory>` uploads the files.

## Decision
- **Endpoint:** `POST /api/folders/pick` runs `powershell.exe -NoProfile -STA -EncodedCommand <script>`.
  - The script opens a `System.Windows.Forms.FolderBrowserDialog` owned by a hidden TopMost form, so it shows in front of the browser.
  - It prints the chosen path as JSON.
  - 5-minute timeout. One picker at a time: a second request gets 409.
  - The path then goes through `resolveFolder` exactly like a typed one.
- **UI (TR-003):**
  - Browse shows `loading` while the dialog is open, and focus returns to Browse when it closes.
  - A picked path replaces whatever was typed, and Name refills.
  - If PowerShell fails, the Field `error` reads "Couldn't open the folder picker. Type or paste the folder path instead."
- **Other platforms:** the macOS and Linux branches are LATER (R-RUN-3).

## Options considered
- **An in-app folder browser over a `GET /api/fs/list` endpoint.** It isn't designed, it would add an endpoint that lists any folder on disk (more attack surface), and it costs more for the same result.

## Consequences
- Windows only, and it needs a manual check, so the ticket runs `with Juan`.
- Tests stub the endpoint with the `CC_FOLDER_PICK_RESULT` environment variable.
