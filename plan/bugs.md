# Bugs

Minor problems that QA found outside a ticket's acceptance criteria. They pass QA (Juan's decision, 2026-10-19) and are recorded here.

- **QA** appends each one with the next free number.
- **The tech lead** triages them into a new ticket, a merge into an existing ticket, or "won't fix" with a reason, and records the outcome next to the bug.

Format:

```
### BUG-001 · <title>
- Found on: T##.## (QA round n)
- Steps: 1. … (start URL, fixture store)
- Expected: …
- Actual: …
- Evidence: test-results/qa/<id>/…png
- Suggested severity: minor | cosmetic
- Status: open | ticket T##.## | merged into T##.## | won't fix (reason)
```

### BUG-001 · Two worktrees on the same CC_PORT silently test each other's server
- Found on: T01.01 (QA round 1)
- Steps: 1. In two worktrees' `command-center/`, start `CC_PORT=5293 npm run e2e` in both at the same time (Git Bash, `DEBUG=pw:webserver`).
- Expected: the second run fails because its own dev server could not start, or it waits for the port, so it never tests another worktree's code.
- Actual: both report `1 passed` and exit 0. The second log shows `[WebServer] Error: Port 5293 is already in use`, but Playwright still ran its test against the first worktree's server. Both runs checked the port before either server was listening, so `reuseExistingServer: false` did not catch it.
- Evidence: test-results/qa/T01.01/explore-same-ccport-a.log and explore-same-ccport-b.log (in the T01.01 worktree)
- Suggested severity: minor (needs the same CC_PORT set by hand in two places; the default free-port path is fine)
- Status: won't fix in code (2026-10-26, tech lead): only with the same CC_PORT set by hand in two worktrees; `npm run e2e` picks a free port and plan/README.md gives each worktree its own. T01.11 adds a README warning

### BUG-002 · shots follows a `//host` route off the dev server and screenshots an outside site
- Found on: T01.01 (QA round 2); same as code review finding CR01.01-05
- Steps: 1. In `command-center/` (Git Bash), run `MSYS_NO_PATHCONV=1 npm run shots -- //example.com`.
- Expected: refused with exit 1, like a file-path route; shots only ever loads the local dev server.
- Actual: exit 0. It wrote `test-results/shots/example-com.png`, a screenshot of the real example.com fetched from the internet. `new URL(route, baseURL)` treats `//` as protocol-relative.
- Evidence: test-results/qa/T01.01/r2-bash-example-com.png (in the T01.01 worktree)
- Suggested severity: minor (only someone typing the command can trigger it, but the script leaves localhost)
- Status: ticket T01.11 (2026-10-26, tech lead)

### BUG-003 · In Windows PowerShell, a mistyped shots option with a bare `--` gives a light shot and exit 0
- Found on: T01.01 (QA round 2); same as code review finding CR01.01-04 (ruled non-blocking)
- Steps: 1. In Windows PowerShell 5.1, from `command-center/`, run `npm run shots -- / --drak`.
- Expected: `Unknown option --drak` with exit 1, as cmd, Git Bash and the quoted `'--'` form do; or at least a warning in the README's PowerShell line.
- Actual: npm swallows `--drak` and the script writes `root.png` (light) with exit 0. The name and the printed `prefers-color-scheme: light` show it, but nothing flags the typo, and the README does not mention it.
- Evidence: test-results/qa/T01.01/r2-ps-root.png (in the T01.01 worktree)
- Suggested severity: minor
- Status: merged into T01.11 (2026-10-26, tech lead): README documents the quoted `'--'` form for PowerShell 5.1; npm's own flag handling is not ours to change

### BUG-004 · shots' file-path message blames Git Bash when the path was typed in cmd or PowerShell
- Found on: T01.01 (QA round 2); same as code review finding CR01.01-06
- Steps: 1. In cmd or PowerShell, from `command-center/`, run `npm run shots -- C:\x --dark`.
- Expected: a message that says routes start with `/`; Git Bash is mentioned only when the route is Git's install folder.
- Actual: `"C:\x" is a file path, not a route. Git Bash rewrites a leading / into its install folder: run with MSYS_NO_PATHCONV=1…`, which is wrong advice in cmd and PowerShell. Exit 1, no image (correct).
- Evidence: the command output in the T01.01 ticket's QA round 2 table
- Suggested severity: cosmetic
- Status: ticket T01.11 (2026-10-26, tech lead)

### BUG-005 · `npm start` crashes when a static file disappears between the check and the read
- Found on: T01.02 (QA round 1); same as code review finding CR01.02-01
- Steps: 1. `npm run build`, then `CC_PORT=5293 node dist-server/main.js` (temp CC_DATA and home). 2. In Git Bash, rename `dist/assets/index-*.js` away and back 400 times in a loop while sending 400 parallel `curl http://127.0.0.1:5293/assets/index-*.js`. The same happens if `npm run build` empties `dist/` while `npm start` is serving.
- Expected: that request fails (404 or a closed connection) and the server keeps running.
- Actual: `Error: ENOENT … open '…\dist\assets\index-QYBGA-aO.js'`, "Unhandled 'error' event" on a ReadStream (main.ts `createReadStream(file).pipe(res)` has no error listener), and the process exits with code 1. Juan's daily server goes down.
- Evidence: the server log quoted in the T01.02 ticket's QA round 1 (Exploration)
- Suggested severity: minor (needs a race; only during a rebuild)
- Status: ticket T01.12 (2026-10-26, tech lead)

### BUG-006 · An invalid CC_PORT is silently replaced by 5280, or fails with a raw RangeError
- Found on: T01.02 (QA round 1); same as code review finding CR01.02-02
- Steps: 1. In `command-center/` with dist-server built, run `CC_PORT=abc node dist-server/main.js`, then `CC_PORT=0 …`, `CC_PORT=70000 …` and `CC_PORT=5293.5 …`.
- Expected: a clear message such as "CC_PORT must be a whole number from 1 to 65535; it is abc" and exit 1, like the Node version check.
- Actual: `abc` and `0` print `Command Center listening on http://127.0.0.1:5280` with no warning. `70000` and `5293.5` print `options.port should be >= 0 and < 65536. Received type number (70000).` and exit 1.
- Evidence: the command output in the T01.02 ticket's QA round 1 (Exploration)
- Suggested severity: minor
- Status: ticket T01.12 (2026-10-26, tech lead)

### BUG-007 · An empty CC_DATA gets filled from the browser's localStorage, so "isolated" test runs can copy real data
- Found on: T01.02 (QA round 1); POC client behaviour in `src/state/store.tsx` (loadData reads localStorage, then the persist effect PUTs it when `/api/data` is null). Not code from this ticket.
- Steps: 1. In a browser profile that once opened Command Center on http://127.0.0.1:5280 with real data, start `npm start` with CC_DATA set to an empty temp folder. 2. Open http://127.0.0.1:5280/.
- Expected: an isolated CC_DATA starts empty or with sample data (R-Q-3). The client does not push data from another session into it.
- Actual: the page showed Juan's real projects, and `PUT /api/data` wrote a `store.json` byte-identical (md5 75863b1f…) to `dashboards/command-center/data/store.json` into the temp CC_DATA. Juan's real file was not changed. QA cleared localStorage (`command-center:v3`) on that origin and deleted the copy.
- Evidence: the network log and md5 comparison in the T01.02 ticket's QA round 1
- Suggested severity: minor (a test-isolation hazard for every QA run on 5280; probably resolved when T02.06/T04.01 replace the POC store, but QA and E2E should clear storage or use a fresh browser context until then)
- Status: ticket T04.01 (the ticket deletes the POC store and `/api/data`; until it merges, QA and E2E use a fresh browser context)

### BUG-008 · `duration(NaN)` reads "Invalid Date" instead of a safe fallback
- Found on: T02.01 (QA round 1)
- Steps: 1. In `command-center/` on `ticket/T02.01`, import `duration` from `shared/dates.ts` (for example with `node --experimental-strip-types`). 2. Call `duration(NaN)`, which is what a caller gets from `Date.now() - Date.parse(undefined)` when a start time is missing or malformed.
- Expected: a harmless value such as "now" or "", so the UI never shows "Invalid Date".
- Actual: `"Invalid Date"` (NaN fails every `<` check and falls through to `toLocaleDateString`).
- Evidence: the exploration list in the T02.01 ticket's QA round 1
- Suggested severity: minor (no caller exists yet; T07.x and T09.x will pass session times into it)
- Status: ticket T07.11 (2026-10-26, tech lead): non-finite input returns "now"

### BUG-009 · The daylight-saving tests never run under a zone with DST on Juan's machine
- Found on: T02.01 (QA round 1)
- Steps: 1. On Juan's machine, run `node -e "console.log(Intl.DateTimeFormat().resolvedOptions().timeZone, new Date(2026,9,20).getTimezoneOffset(), new Date(2026,10,2).getTimezoneOffset())"`. 2. In Git Bash, run `TZ=America/Chicago node -e "<same>"`.
- Expected: `npm run verify` runs the shared/dates.test.ts "daylight-saving change on Nov 1" tests across a real clock change, for example by pinning `TZ` (such as America/Chicago) for the node test project in the Vitest config or the test script.
- Actual: the machine zone is America/Costa_Rica, with offset 360 on both dates (no DST). Git Bash overwrites `TZ`, so step 2 also prints America/Costa_Rica. The DST tests pass without ever crossing a clock change, so a regression that uses ms-based day maths would go unnoticed. (`$env:TZ` in PowerShell does work: under Chicago, all 32 shared tests pass.)
- Evidence: the "Note on the Evidence" in the T02.01 ticket's QA round 1
- Suggested severity: minor (test coverage; the code is correct today)
- Status: ticket T01.11 (2026-10-26, tech lead): the DST tests pin TZ themselves and assert the pin took

### BUG-010 · In dark, `body` keeps the light `--color-app` background
- Found on: T03.02 (QA round 1)
- Steps: 1. `npm run dev -- --port 5292`, open `http://127.0.0.1:5292/__ds` with localStorage cleared. 2. `browser_emulate_media` colorScheme `dark` (or pick Dark in the gallery's Theme control). 3. In the console, run `getComputedStyle(document.body).backgroundColor` and `getComputedStyle(document.documentElement).getPropertyValue('--bg')`.
- Expected: `body` uses the theme background (`--bg`, #0c0f14 in dark), so nothing light shows behind the app: not before React paints, not on overscroll, not on a page shorter than the window.
- Actual: `--bg` is #0c0f14, but body is rgb(244, 245, 247). src/index.css:96 sets `body { background: var(--color-app) }`, and `--color-app` is hard-coded `#F4F5F7` (src/index.css:77, from the POC/Tailwind theme) with no dark value. The gallery paints its own dark background, so it is not visible there today, but a light flash or strip can show in dark.
- Evidence: values read in the browser during T03.02 QA round 1 (see the ticket's QA section); full-page dark shot test-results/qa/T03.02/07-gallery-dark.png (in the T03.02 worktree) looks correct only because the gallery covers the body.
- Suggested severity: minor
- Status: merged into T04.01 (2026-10-26, tech lead): body paints `--bg`, AC 8

### BUG-011 · `medianMs` reports the upper middle value, not the median, for an even run count
- Found on: T01.10 (QA round 1); same as code review finding CRT01.10-01 (non-blocking)
- Steps: 1. In the T01.10 worktree's `command-center/`, call `medianMs(label, fn, 6)` from `tests/perf.ts` with a `fn` whose six timed runs take 1, 2, 3, 4, 5 and 6 ms (QA used a scratch script that imports `tests/perf.ts`; no app code changed).
- Expected: the printed and returned median is 3.5 ms (the mean of the two middle values), or `medianMs` rejects an even `runs`.
- Actual: `runs=6 demo: median 4.00 ms of 6 runs (1.00, 2.00, 3.02, 4.00, 5.00, 6.00)`; it returns 4.00. `tests/perf.ts:13` takes `sorted[Math.floor(runs / 2)]`. The current caller uses the default 5 runs, so today's result is correct; T05.01, T07.03 and T13.01 will reuse the helper.
- Evidence: test-results/qa/T01.10/explore-median-even-runs.log (in the T01.10 worktree)
- Suggested severity: minor
- Status: ticket T01.11 (2026-10-26, tech lead)

### BUG-012 · A store saved with a UTF-8 BOM is refused as "not valid JSON"
- Found on: T02.02 (QA round 1)
- Steps: 1. Start with a temp folder: `CC_DATA=<temp> npm run dev -- --port 5286 --strictPort` in the T02.02 worktree's `command-center/`. 2. Save a valid schema-4 store into `<temp>/cc-store.json` with a UTF-8 BOM. This is what Windows PowerShell 5.1 (the default on Juan's machine) writes with `Get-Content … | Set-Content -Encoding UTF8`, and what "UTF-8 with BOM" in an editor writes. 3. `curl http://127.0.0.1:5286/api/state`. 4. Stop the server and start it again on the same folder.
- Expected: the BOM is skipped (RFC 8259 lets a parser ignore it), so the hand edit reloads, and the server opens the file at startup.
- Actual: the server logs "cc-store.json changed on disk but was not loaded: cc-store.json is not valid JSON. Keeping the data in memory." and keeps the old data; the next save will overwrite the hand edit. At startup, `GET /api/state` → 500 `{"error":"cc-store.json is not valid JSON"}`. The file is left untouched, so no data is lost. The same bytes without the 3-byte BOM reload at once. The message gives no position, which is confusing because the file looks valid in any editor. `parseStore` (`server/store/backend.ts`) calls `JSON.parse(text)` on the raw text.
- Evidence: `test-results/qa/T02.02/dev1.log` (last "not valid JSON" line), `dev3.log` (startup), in the T02.02 worktree; the T02.02 ticket's QA round 1 section
- Suggested severity: minor (T02.03's `migrate()` may be the natural place to strip a BOM)
- Status: ticket T02.10 (2026-10-26, tech lead)

### BUG-013 · A process killed mid-save leaves temp files in data/ and data/backups/ that are never removed
- Found on: T02.02 (QA round 1)
- Steps: 1. In the T02.02 worktree, run `node --experimental-strip-types test-results/qa/T02.02/kill.ts <worktree>/command-center <temp> 50`. A child saves a 2 MB store in a loop through `openStore(fileBackend(temp))` and is hard-killed with `taskkill /F` at a random 0–300 ms, 50 times. 2. List `<temp>` and `<temp>/backups`. 3. Open the store once more, apply one change, flush, and list again.
- Expected: leftover `cc-store.json.<pid>.<n>.tmp` and `cc-store-*.json.<pid>.<n>.tmp` files are cleaned up, for example at startup or by `pruneBackups`, so the data folder can't grow without bound.
- Actual: 3 temp files in `data/` and 12 in `data/backups/` (about 12 MB in all) stay after a clean save. `pruneBackups` only matches `cc-store-*.json`. The main file and every `.json` backup were valid, so no data was lost. The leftover in `data/` was noted as harmless in the round 0 Evidence; the ones in `backups/` weren't mentioned.
- Evidence: `kill.ts` output in the T02.02 ticket's QA round 1 section
- Suggested severity: minor
- Status: ticket T02.10 (2026-10-26, tech lead): stale temp files (over 10 minutes old, our name pattern only) removed at open and on prune

### BUG-014 · DateInput: Clear is disabled while the date field still shows a partly typed date
- Found on: T03.03 (QA round 1)
- Steps: 1. In the T03.03 worktree's `command-center/`, `npm run dev -- --port 5295`, open `http://127.0.0.1:5295/__ds` with localStorage cleared. 2. Click the month segment of the first DateInput ("Due", value 2026-10-23). 3. Press Backspace.
- Expected: either the whole date is still clearable with "Clear due date", or the field and the Clear button agree (a field showing date parts offers Clear).
- Actual: the field shows `mm/23/2026`, but its value is `""` (Chromium reports a partial date as empty). So "Clear due date" is disabled and the gallery caption says "value: none". To get rid of the leftover day and year, you have to Backspace each segment. This follows the components.md rule "empty (Clear disabled)" and bundle.js, so it may be a design question (for example, check `validity.badInput` as well as the value).
- Evidence: test-results/qa/T03.03/explore-date-partial-light.png (in the T03.03 worktree); the T03.03 ticket's QA round 1 section
- Suggested severity: minor
- Status: won't fix (2026-10-26, tech lead): matches components.md DateInput ("empty: Clear disabled"); Chromium reports a partial date as empty and nothing is saved, so no data is wrong. Revisit only if the ux-designer changes the contract

### BUG-015 · A question is missed when the message mentions ``` in prose (an unclosed fence hides everything after it)
- Found on: T07.01 (QA round 1)
- Steps: in the T07.01 worktree's `command-center/`, call `deriveStatus` (server/claude/status.ts) on a non-background ended turn with lastText "Use ``` to fence. Did that work?".
- Expected: waiting (the question is plain prose).
- Actual: review. The fence rule treats the inline ``` as an unclosed fence that runs to the end of the message, so the `?` is dropped. Rare: it needs ``` written inline in a sentence with no closing fence.
- Evidence: probe output in the T07.01 ticket's QA round 1 section
- Suggested severity: minor
- Status: ticket T07.11 (2026-10-26, tech lead): a fence opens only at the start of a line (CommonMark)

### BUG-016 · A question that ends with a full-width question mark (？) is not detected
- Found on: T07.01 (QA round 1)
- Steps: `deriveStatus` on a non-background ended turn with lastText "続けますか？".
- Expected: waiting (a question).
- Actual: review, because only ASCII `?` is checked. Matters if Claude answers in Japanese or Chinese. R-CL-23 says `?`, so this may be won't fix.
- Evidence: probe output in the T07.01 ticket's QA round 1 section
- Suggested severity: minor
- Status: ticket T07.11 (2026-10-26, tech lead): `？` counts as `?` (reading of R-CL-23, see decisions.md)

### BUG-017 · Combobox: with a scrolling list, Tab moves focus into the listbox instead of leaving the field
- Found on: T03.04 (QA round 1)
- Steps: 1. In the T03.04 worktree's `command-center/`, `npm run dev -- --port 5293`, open `http://127.0.0.1:5293/__ds` (localStorage cleared). 2. Click the "Project (40)" Combobox (`#ds-cb-many`) so the list opens (it scrolls, 264 px high). 3. Press Tab. 4. Press Tab again.
- Expected: Tab leaves the field in one press and closes the list (like the 6-option Combobox, whose list does not scroll).
- Actual: the first Tab puts focus on the `listbox` element itself (`#ds-cb-many-list`, no tabindex, no `aria-activedescendant`; Chromium makes a scrolling box keyboard focusable) while the list stays open and `aria-expanded="true"`; the second Tab closes it and moves on. A keyboard or screen-reader user gets an extra Tab stop on a listbox with no active option. A fix could be `tabindex="-1"` on the listbox.
- Evidence: observed values in the T03.04 ticket's QA round 1 section
- Suggested severity: minor
- Status: ticket T03.15 (2026-10-26, tech lead); TR-010 accepted 2026-10-26 (design system 1793050119-adb8 mirrors it)

### BUG-018 · Button colour transitions (0.15 s) still run under reduced motion
- Found on: T03.04 (QA round 1)
- Steps: 1. `http://127.0.0.1:5293/__ds` in the T03.04 worktree, emulate `prefers-reduced-motion: reduce`. 2. In the Menu section read `getComputedStyle` of the `.cc-btn` triggers ("More actions", "Weekly options").
- Expected: no motion in the section (test plan step 8).
- Actual: no `animation` anywhere, but the `.cc-btn` atom (T03.02) has `transition-duration: 0.15s` on three properties. It is a short colour fade, not movement, so it is only cosmetic; flagged because the rule says reduced motion means none.
- Evidence: observed values in the T03.04 ticket's QA round 1 section
- Suggested severity: minor
- Status: fixed by T03.13 (2026-10-26, tech lead): cc.css `@media (prefers-reduced-motion: reduce) { .cc-btn { transition: none } }` (TR-006); recheck in T13.02

### BUG-019 · A task deleted just before its project is archived cannot be undone, and is lost when the toast closes
- Found on: T02.05 (QA round 1; reviewer note CR05-06)
- Steps: POST `/api/commands` on a dev server with a temp CC_DATA: 1. `task.create` into project P. 2. `task.delete` it (reply has `pendingDeleteId`). 3. `project.archive` P (before the Undo toast closes; two tabs, or a fast second click in one). 4. `task.undoDelete` with that id. 5. `pendingDelete.finalize` (the toast closing). 6. `project.unarchive` P.
- Expected: the deleted task can still be brought back, or at least is not silently gone.
- Actual: step 4 is refused (400 "P is archived. Unarchive it to change its tasks."); the pending delete stays, so Undo works again after an unarchive but only while the toast is open. After step 5 the task is gone for good; step 6 shows no trace of it. Tech lead accepted the refusal on 2026-10-21; logged because it loses a task. Suggested fix: let `task.undoDelete` restore into an archived project (the task returns to the read-only project as it was).
- Evidence: `command-center/test-results/qa/T02.05/run2-T02.05.log` in the T02.05 worktree (line "CR05-06 flow")
- Suggested severity: minor (needs a delete and an archive inside the toast window)
- Status: fixed by T02.09 (QA passed 2026-10-25; T02.09 done and merged into v1)

### BUG-020 · `task.create` with a client-chosen id equal to a task inside a pending project delete creates a duplicate id after Undo
- Found on: T02.05 (QA round 1; reviewer note CR05-04)
- Steps: 1. Project P with a task T. 2. `project.delete` P (pending). 3. `task.create` with `id` = T's id. 4. `project.undoDelete`.
- Expected: step 3 is refused "That task id is already in use."
- Actual: step 3 returns 200, and after step 4 `/api/state` has two tasks with the same id. The UI never picks ids, so this needs a hand-made request.
- Evidence: `command-center/test-results/qa/T02.05/run2-T02.05.log` ("CR05-04")
- Suggested severity: minor
- Status: ticket T02.11 (2026-10-26, tech lead)

### BUG-021 · A project delete finalized after a new project took the same folder leaves that folder in `deletedFolders`
- Found on: T02.05 (QA round 1; reviewer note CR05-01)
- Steps: 1. `project.delete` P (folder F). 2. `project.create` on F (allowed, P is gone). 3. `pendingDelete.finalize` P's pending id.
- Expected: `deletedFolders` does not list F (delete-project.md AC 7: creating removes it; a live project uses it).
- Actual: `deletedFolders` is `[F]` while the new project uses F. Also, `project.undoDelete` does not forget the folder. Harmless for import (folders in use are skipped) but the list is wrong.
- Evidence: `command-center/test-results/qa/T02.05/run2-T02.05.log` ("CR05-01")
- Suggested severity: minor
- Status: ticket T02.11 (2026-10-26, tech lead)

### BUG-022 · With CC_DATA given as an 8.3 short or linked path, the app's own data folder is accepted as a project folder
- Found on: T02.05 (QA round 1; reviewer note CR05-05)
- Steps: start the server with `CC_DATA=C:\Users\JUANRA~1\qa\data` (a folder outside Temp), then `project.create` with `folder` `C:\Users\Juan Ramirez\qa\data` (and `...\data\backups`).
- Expected: 400 "Pick a project folder, not a temporary folder." (as with the long form of CC_DATA).
- Actual: 200, a project on the data folder is created. The resolved folder is canonical, but `app.ts` passes `[dataDir]` as configured so the within-check misses. With CC_DATA in the long form the same requests are refused.
- Evidence: observed in the T02.05 QA round 1 section
- Suggested severity: minor (needs a short or linked CC_DATA)
- Status: ticket T05.09 (2026-10-26, tech lead). One `appFolders(dataDir)` list (configured and real form) shared by `POST /api/commands`, the importer and `/api/folders/check`; T05.03 depends on it

### BUG-023 · `meta.lastProjectId` keeps pointing at a project after that project's delete is finalized
- Found on: T02.05 (QA round 1)
- Steps: 1. `meta.setLastProject` for P. 2. `project.delete` P, then `pendingDelete.finalize`. 3. `GET /api/state`.
- Expected: `meta.lastProjectId` is cleared (or T06.01 ignores an id with no project).
- Actual: `meta.lastProjectId` is still P's id. T06.01 (Add task default project) reads it, so it must check that the project exists and is active, or finalize must clear it.
- Evidence: `command-center/test-results/qa/T02.05/run2-T02.05.log` (last line)
- Suggested severity: minor (add to T06.01's Context)
- Status: merged into T06.01 (2026-10-26, tech lead): the Add task default uses `meta.lastProjectId` only when it names an active project (AC 7)

### BUG-024 · `readRegistry` throws when a registry file holds the JSON `null`
- Found on: T07.02 (QA round 1)
- Steps: in a fixture Claude home, write `sessions/odd.json` containing `null`, then call `readRegistry(home)` (`command-center/server/claude/registry.ts`).
- Expected: the file is skipped, as the doc comment says ("one that is not an entry, is skipped"); the other live entries are returned.
- Actual: `TypeError: Cannot destructure property 'pid' of 'raw' as it is null` at registry.ts:31; no entries are returned and the caller (the T07.03 follower) would see the throw. `[]`, numbers, strings, torn JSON and entries with a bad pid are all skipped correctly; only `null` escapes.
- Evidence: `%TEMP%\T07.02-explore.log` (script: scratchpad `T07.02-explore.mts`); stack seen on first run
- Suggested severity: minor (needs a file that is exactly `null`; Claude does not write one). Fix: check `raw && typeof raw === 'object'` before destructuring.
- Status: ticket T07.11 (2026-10-26, tech lead)

### BUG-025 · `body` keeps the light app colour in the dark theme (`--color-app` is not themed)
- Found on: T03.13 (QA round 1)
- Steps: open `/__ds` with the OS colour scheme dark (`browser_emulate_media` colorScheme dark), so `html[data-theme="dark"]`. In the console run `getComputedStyle(document.body).backgroundColor`.
- Expected: a dark colour (the `--bg` token is `#0c0f14` in dark).
- Actual: `rgb(244, 245, 247)` (`--color-app: #F4F5F7`, `src/index.css` lines 77 and 96). The gallery root paints its own dark background over it, so the screenshots look right; the body colour only shows where nothing covers it (overscroll, areas below short content, a page without that wrapper).
- Evidence: `command-center/test-results/qa/T03.13/select-dark.png` (looks dark; the computed body value above is the finding)
- Suggested severity: minor (check the real app shell in T04.x before it matters; one-line fix: `body { background: var(--bg) }`)
- Status: merged into T04.01 (2026-10-26, tech lead); duplicate of BUG-010

### BUG-026 · ChatPanel sends on the Enter that ends an IME composition in Safari-style keydown (keyCode 229, isComposing false)
- Found on: T03.09 (QA round 1)
- Steps: open `/__ds`, ChatPanel "Live composer". Type text, focus the composer, dispatch `keydown` `{key:'Enter'}` with `keyCode` 229 and `isComposing` false (what Safari fires for the Enter that confirms a composition, after `compositionend`).
- Expected: ignored, like the `isComposing: true` case (which is ignored correctly).
- Actual: the message is sent and the composer cleared. `ChatPanel.tsx:92` checks only `e.nativeEvent.isComposing`.
- Evidence: observed values in the browser session (no screenshot); Chromium with real IME was not available to QA
- Suggested severity: minor (only Safari; fix: also return when `e.keyCode === 229`)
- Status: ticket T03.15 (2026-10-26, tech lead)

### BUG-027 · ChatMessage code-region name reads "You's message with code; use arrow keys to scroll"
- Found on: T03.09 (QA round 1), component from T03.14
- Steps: open `/__ds`, ChatPanel section, "Long log"; read the `aria-label` of the focusable region in a user (You) bubble that holds code.
- Expected: a correct name, for example "Your message with code; use arrow keys to scroll".
- Actual: "You's message with code; use arrow keys to scroll". The same region is a tab stop even when nothing overflows (scrollWidth 286 = clientWidth 286).
- Evidence: DOM query on `/__ds`: `role=region` elements with `aria-label*="code"`
- Suggested severity: minor (copy; check the tab stop only when it scrolls is the design system's choice)
- Status: ticket T03.16 (2026-10-26, tech lead): TR-008 accepted, option A (design system 1793050119-adb8)

### BUG-028 · AttentionPanel Loading state shows the badge "Nothing needs you"
- Found on: T03.09 (QA round 1)
- Steps: open `/__ds`, AttentionPanel, "Loading" example.
- Expected: no empty-state claim while loading (hide the count badge, or show nothing).
- Actual: header reads "Nothing needs you" above the skeleton, which is false until data arrives.
- Evidence: `command-center/test-results/qa/T03.09/attentionpanel-light.png` (last panel)
- Suggested severity: minor (matches the bundle; decide with the ux-designer)
- Status: ticket T03.16 (2026-10-26, tech lead): TR-009 accepted, option A (design system 1793050119-adb8)

### BUG-029 · A project (non-general) task accepts a conversation through the API
- Found on: T08.01 (QA round 1); same as CR08.01-01
- Steps: with `npm run dev:fixtures -- --port 5288 --store default`, `curl -X POST http://127.0.0.1:5288/api/conversations/t-onboarding/send -H 'content-type: application/json' -H 'Origin: http://127.0.0.1:5288' -d '{"text":"hi"}'` (t-onboarding belongs to p-playground), then GET `/api/conversations/t-onboarding`.
- Expected: refused (400 or 404): only general tasks have a conversation.
- Actual: 202; GET lists `you` "hi" and a `claude` reply, so the project task now has a `chat`.
- Evidence: curl output in the T08.01 QA round 1 section (no UI)
- Suggested severity: minor (no UI reaches it yet)
- Status: merged into T08.03 (2026-10-26, tech lead): AC 1

### BUG-030 · A failed message shows twice once the transcript holds it and a terminal turn is added
- Found on: T08.01 (QA round 1); extends CR08.01-03 (no retry needed)
- Steps: on t-kevin send `{"text":"break it #scenario:error"}` (stub writes the prompt to the transcript, then fails; message saved with `failed: true`). Append a terminal turn to that transcript (a user and a claude line). GET `/api/conversations/t-kevin`.
- Expected: "break it #scenario:error" once.
- Actual: twice, once with `failed: true` and once from the transcript (before the terminal turn was added, GET showed it once).
- Evidence: GET output in the T08.01 QA round 1 section
- Suggested severity: minor (depends on whether the real CLI writes the prompt of a failed turn)
- Status: merged into T08.03 (2026-10-26, tech lead): new AC 6 (shows once, not failed, once later turns follow it)

### BUG-031 · On /__ds at 1280x720 the open Menu sample covers the lower-left of the open "Project (40)" Combobox list
- Found on: T03.15 (QA round 1); not caused by it (the ticket's diff touches no gallery layout)
- Steps: open `/__ds` at 1280x720, click "Project (40)" (`#ds-cb-many`) so the list opens; the "Move to" Menu sample below it is drawn over the list's left 220 px.
- Expected: the open list sits above the Menu sample, or the gallery leaves room, so the whole list can be reached with the mouse wheel.
- Actual: `document.elementFromPoint` at list top-left returns `.cc-menu__label` (Pending, Review), not an option; the wheel over that part scrolls the page, not the list. The right part of the list (scrollbar side) works. At the MCP default viewport the list was on top, so it depends on window height.
- Evidence: test-results/qa/T03.15/03-overlap-1280-light.png (in the T03.15 worktree)
- Suggested severity: minor (gallery page only)
- Status: won't fix (2026-10-26, tech lead): gallery only. The /__ds page keeps a Menu specimen permanently open next to the Combobox; in the app only one popup is open at a time (opening one closes the other), so the overlap cannot happen there. T13.02 checks popups on real pages

### BUG-032 · One stale temp file that cannot be deleted stops backups from being pruned
- Found on: T02.10 (QA round 1); same as reviewer note CR02.10-01; already ticketed as T02.12
- Steps: Windows. Server running with a fixture CC_DATA. Put `cc-store-2026-10-26T10-00-00-000.json.999.7.tmp` in `backups/`, set its modified time 1 hour back, and hold it open with `[IO.File]::Open(path,'Open','ReadWrite','None')` in PowerShell. Make 16 changes (`POST /api/commands` task.create) so there are more than 10 backups.
- Expected: backups are pruned to the last 10 plus the newest per day (10 here); the one temp that cannot go is skipped.
- Actual: 21 backups remain; each save logs `Command Center could not update the backups ...: EBUSY: resource busy or locked, unlink '...999.7.tmp'`. `removeStaleTemps` rejects before the prune step runs.
- Evidence: dev server log and `ls backups` in the T02.10 QA round 1 section
- Suggested severity: minor (needs a locked temp that is over 10 minutes old)
- Status: ticket T02.12

### BUG-033 · On /__ds, a Dialog whose opener is removed while it is open returns focus to the body
- Found on: T03.10 (QA round 1, exploration)
- Steps: open `/__ds`, open the "Open dialog" dialog, remove the opener in the console (`[...document.querySelectorAll('button')].find(b => b.textContent === 'Open dialog').remove()`), press Escape.
- Expected: focus lands on a sensible element.
- Actual: the dialog closes and `document.activeElement` is `BODY`. The fallback in `ModalLayer` is `#cc-main`, which the gallery page does not have. Inside an AppShell it works: a scratch harness (AppShell, Dialog, opener removed, Escape) ended on `MAIN#cc-main`. Only the gallery is affected; pages in the app always have the shell.
- Evidence: scripted run, described in the T03.10 QA round 1 section
- Suggested severity: minor (gallery page only; re-check on the first page that removes an opener, for example deleting a task from its drawer)
- Status: merged into T06.05 (2026-10-26, tech lead): QA step 3 checks focus lands on `main#cc-main` after Delete task removes the opener card. Gallery-only otherwise (the gallery has no `#cc-main`); won't fix there

### BUG-034 · A stale temp that stays locked is logged on every load and every save, not once
- Found on: T02.12 (QA round 1)
- Steps: Windows, fixture CC_DATA. Put `backups/cc-store-2026-10-26T09-00-02-000.json.992.1.tmp` there, set its modified time 1 hour back, hold it open with `[IO.File]::Open(path,'Open','Read','None')`. Start `npm run dev -- --port 5283 --strictPort`, open `/api/state`, then `POST /api/commands` task.create a few times with the app Origin.
- Expected: one `stale temp not removed` line for that file in `data/logs/server.log`.
- Actual: one line per `load()` and per prune: 2 lines at startup (load, then the first save's prune), then 1 per backup written; 4 lines for the same file after 3 saves. Each single prune logs exactly once, so AC 2 holds. While a lock lasts, the log grows with every save.
- Evidence: server.log excerpt in the T02.12 QA round 1 section
- Suggested severity: minor (needs a locked temp over 10 minutes old; only log noise)
- Status: won't fix (2026-10-26, Juan accepted per-prune logging): a temp that stays locked logs one line per load or prune; rare and short-lived, and each line helps find the lock


### BUG-035 · Closing the 360 px sidebar overlay with a scrim click leaves focus on the body
- Found on: T04.01 (QA round 1)
- Steps: open `/` at 360x800, click Menu, click the scrim strip at the right edge (x 350, y 400).
- Expected: the overlay closes and focus goes back to the Menu button (as it does after Escape, and to `main#cc-main` after choosing a row).
- Actual: the overlay closes and `document.activeElement` is `BODY`. Mouse-only path: a keyboard user cannot click the scrim, and Escape returns focus to the Menu button correctly.
- Evidence: scripted run, `test-results/qa/T04.01/06-narrow-overlay-open-light-360.png` (overlay open) in the T04.01 worktree
- Suggested severity: minor (mouse-only; tech lead to confirm against the focus-to-body ruling of 2026-10-21)
- Status: ticket T04.04 (2026-10-26, tech lead): focus never drops to the body (2026-10-21 rule)

### BUG-036 · Clicking the sidebar link of the page you are on adds a history entry each time
- Found on: T04.01 (QA round 1, exploration)
- Steps: open `/`, click "Playground" in the sidebar, then click "Playground" five more times; read `history.length`.
- Expected: no new entries (same URL, so replace, as a react-router `Link` does).
- Actual: `history.length` goes from 3 to 8; Back then needs six presses to leave the page. `SidebarContainer.onClick` calls `navigate(...)` without `replace` when the target equals the current location.
- Evidence: scripted run (headless Playwright against `dev:fixtures --store default`)
- Suggested severity: minor
- Status: ticket T04.04 (2026-10-26, tech lead)

### BUG-037 · An unknown URL marks "Home" as the current page in the sidebar
- Found on: T04.01 (QA round 1, exploration)
- Steps: open `/nope` (any path with no route).
- Expected: the "Page not found" page, with no sidebar row marked current.
- Actual: the not-found page shows, and the Home row has `aria-current="page"` and the active highlight. (`/projects/p-missing` correctly marks nothing.)
- Evidence: `test-results/qa/T04.01/04-notfound-light.png` in the T04.01 worktree
- Suggested severity: minor
- Status: ticket T04.04 (2026-10-26, tech lead)

### BUG-038 · e2e "T03.07 organism sections in dark have no axe violations" failed once under load, passes alone
- Found on: T02.11 (QA round 1, full `npm run verify`)
- Steps: `npm run verify` in the T02.11 worktree (machine busy); the test at `tests/e2e/ds-organisms.spec.ts:14` failed once with an axe violation in dark; rerunning the file alone: 13 of 13 passed.
- Expected: the same result every run.
- Actual: one run failed, the rerun passed. T02.11 touches no UI, so it is not caused by that change (likely a check taken mid-transition; same family as T01.13).
- Evidence: `test-results/e2e/ds-organisms-T03-07-organi-4dd5c-dark-have-no-axe-violations-chromium/error-context.md` in the T02.11 worktree
- Suggested severity: minor
- Status: merged into T01.14 (2026-10-26, tech lead): AC 6, wait for theme and fonts and emulate reduced motion before dark axe

### BUG-039 · The project board shows live Add task and Archive project buttons, and the lane Add task row, while it is still loading
- Found on: T05.02 (QA round 1)
- Steps: open `/projects/p-playground` with the API slowed by 3 s (Playwright `route('**/api/**')` delay); look at the page at 0.7 s.
- Expected: a loading page offers no actions on a project that is not loaded yet (the title is the placeholder "Project", the tasks are skeletons).
- Actual: header "Add task" and "Archive project" are enabled and the Pending lane shows its dashed "Add task" row under the skeleton cards. Today they are inert; once T06.01 and T05.07 wire them, they would act on an unknown project.
- Evidence: `test-results/qa/T05.02/08-loading-light.png` in the T05.02 worktree
- Suggested severity: minor (fold into T06.01 / T05.07: disable until the project is loaded)
- Status: merged into T05.07 (2026-11-01, tech lead): it wires the header Archive button; it also makes Add task and the lane row inert while loading if T06.01 did not.

### BUG-040 · A project whose folder is missing still shows the "Create CLAUDE.md" tag
- Found on: T05.02 (QA round 1)
- Steps: open `/projects/p-acme` (folder missing, banner shown); look at the tag next to the path; click it.
- Expected: no offer to create a file in a folder that does not exist (or the tag says why it cannot), since the banner above says to change the folder first.
- Actual: the tag reads "Create CLAUDE.md" and goes to `/projects/p-acme/context`. (`GET /api/projects/p-acme/claude-md` answers `{"exists":false,"folderMissing":true}`, so the page has what it needs.)
- Evidence: `test-results/qa/T05.02/07-acme-light.png` in the T05.02 worktree
- Suggested severity: minor (decide with T05.05, which owns the Context tab)
- Fixed in T05.05 (round 1): the header shows no CLAUDE.md tag while the folder is missing; the Context card shows the folder error and no Create CLAUDE.md.
- Status: merged into T05.05 (2026-11-01, tech lead): scope widening confirmed, T05.05 AC 12; QA verified it in T05.05 round 1. Closes when T05.05 merges.

### BUG-041 · On /__ds, a toast closed by keyboard with its opener gone or disabled leaves focus on BODY
- Found on: T04.02 (QA round 2)
- Steps: open `/__ds` (dev only); focus "Drawer open"; fire "Deleted task, Undo" (click it from the console so focus stays); Tab twice to the toast's Close; in the console set `Drawer open`.disabled = true; press Enter on Close.
- Expected: AC 10 and the Scope bullet: focus falls back to `main#cc-main`, else the first `main`.
- Actual: `document.activeElement` is BODY. The gallery page's `<main>` has no id and no `tabIndex={-1}`, so `focus()` on it does nothing. On `/` (AppLayout, `main#cc-main` with tabindex -1) the same test lands on `MAIN#cc-main` as required.
- Evidence: observed values above; no screenshot (focus state only)
- Suggested severity: minor (dev-only page; make the fallback set tabindex -1 on the first `main` before focusing, or give the gallery main `tabIndex={-1}`)
- Status: won't fix (2026-11-01, tech lead): severity minor confirmed; `/__ds` only. Every app route has `main#cc-main` with tabindex -1 and QA saw the fallback land there; same ruling as BUG-033 (gallery-only focus fallback). T13.02 checks toast focus on real routes.

### BUG-042 · On a 1400 px window the sideways autoscroll zone covers the whole In review lane, so a slow drop there lands in Done
- Found on: T06.02 (QA round 1)
- Steps: open the Playground board at 1400x900 (board scrolled to the left, In review is the last full lane at the right edge). Press the "Renew the staging certificate" card, move slowly to the top of "Update the contributor guide" in In review, pause 150 ms, release.
- Expected: the card lands in In review, between the neighbours under the pointer (it does at 1800 px wide, where nothing scrolls).
- Actual: the pointer sits inside the right-hand autoscroll band, the board keeps scrolling sideways under the held pointer, and the drop lands in Done ("Dropped ... in Done, position 2 of 2"). Moving the pointer back to the left of the band before releasing avoids it; the user has to know to do that, or to scroll the board first.
- Evidence: `test-results/qa/T06.02/step3-lifted-light.png` in the T06.02 worktree (Done lane highlighted while the pointer is over In review)
- Suggested severity: minor (dnd-kit's default 20 percent edge band; a smaller band or a start delay on sideways autoscroll would help)
- Status: merged into T06.08 (2026-11-01, tech lead): raised from minor; drag and drop is a hard requirement and 1280 to 1400 px is a normal laptop width. Autoscroll edge bands at most 64 px on both axes; AC 8 to 13 with real-mouse tests at 1280, 1400 and 1800 px (slow drop on In review lands in In review, board stays scrolled left; sideways autoscroll still works at the very edge)


### BUG-043 · New project dialog: the "Folders Claude has worked in" paths are not in the mono font
- Found on: T05.03 (QA round 1)
- Steps: with a folder Claude has worked in that is not a project yet (fixture: add a transcript with a `cwd` outside %TEMP% to the QA claude-home), open New project at 1280 px.
- Expected: Scope says "each the full path in mono" (like the Folder input, `Geist Mono`).
- Actual: the suggestion buttons render in the sans font (`Geist Variable`, 14 px). The button has the classes `cc-nav cc-focus mono-sm`, and `.cc-nav` sets `font-family` after `.mono-sm` (the same cascade clash the engineer already fixed for `.cc-input.mono`).
- Evidence: `test-results/qa/T05.03/shots/10-suggestions-light.png` in the T05.03 worktree; computed `font-family` of `[role=dialog] li button`.
- Suggested severity: minor (cosmetic)
- Status: ticketed as T05.11 (2026-11-01, tech lead), with BUG-044: same dialog, T05.03 is done; fix locally, never in `.cc-nav`.

### BUG-044 · New project dialog at 360 px: the Folder input is only about 130 px wide
- Found on: T05.03 (QA round 1)
- Steps: open `/` at 360x800, Menu, New project.
- Expected: a Folder field wide enough to see and edit a path; Juan types or pastes full paths there.
- Actual: the input and Browse share one row; Browse is about 108 px wide, so the input is about 132 px (it shows roughly "C:\Users\Juar") and the "where the work lives" hint wraps to two lines beside the label. Nothing overflows sideways and it is usable, but it is cramped.
- Evidence: `test-results/qa/T05.03/shots/14-sheet-light-360.png`, `14-sheet-dark-360.png`
- Suggested severity: minor (stack Browse under the input below 768 px, or shrink it to the icon)
- Status: ticketed as T05.11 (2026-11-01, tech lead): below 768 px the input takes the full row and Browse sits under it.

### BUG-045 · Autoscroll: holding still in the bottom-right corner scrolls the page but never the board sideways until the mouse moves
- Found on: T06.08 (QA round 1; same as code-review note CR06.08-01)
- Steps: 1000x420 window, `/projects/p-playground` with 12 cards in Pending (add tasks), scroll so a card is in view, press a card, move to the bottom-right corner (20 px from the right edge of the board and the bottom of the window) and hold the button without moving.
- Expected: both edges are "held", so after the page reached its end the board also scrolls sideways (the Evidence line says so).
- Actual: the page scrolls to its end (scrollY 948) and then nothing moves for 3 s (`scrollLeft` stays 0). Moving the pointer by 1 px makes the board scroll sideways at once, to its end (676). A real hand jitters, so it is rarely noticeable; a perfectly still pointer (or a held touch) just stops after the page scroll.
- Evidence: `test-results/qa/T06.08/corner-hold-1000x420-light.png` in the T06.08 worktree
- Suggested severity: minor (dnd-kit keeps the first scroller that has speed until the pointer moves; also correct the Evidence sentence)
- Status: won't fix (2026-11-01, tech lead): severity minor confirmed; already accepted as known behaviour in `decisions.md` 2026-11-01 item 4 (CR06.08-01). No drop lands in the wrong place and any pointer movement resumes the sideways scroll; a fix means driving dnd-kit's autoscroller by hand (synthetic pointer moves or our own loop) inside the drag layer, which risks the drag hard requirement for a perfectly still pointer that a hand does not produce. Reopen if Juan meets it.

### BUG-046 · Two Back presses in the same instant leave the URL on the Board while the page still shows the dirty Context
- Found on: T05.10 (QA round 1, exploration)
- Steps: `/projects/p-dashboards` (fixtures), click Context, type in CLAUDE.md, run `history.back(); history.back()` in the console (two Back in one tick).
- Expected: one "Discard changes to CLAUDE.md?" dialog, URL stays on Context.
- Actual: dialog opens, but the address bar shows `/projects/p-dashboards` while the page is still the Context editor with the edits; Discard leaves the same mismatch (URL Board, Context shown, `main` focused). With 400 ms between the two Backs it behaves correctly (URL stays on Context, one dialog). A person can hardly press twice in the same tick.
- Evidence: `test-results/qa/T05.10/03-doubleback-light.png` in the T05.10 worktree
- Suggested severity: minor
- Status: won't fix (2026-11-01, tech lead): severity minor confirmed; two Back presses in the same tick are not a human action (400 ms apart works, and a mouse double-press is several ticks apart), and no edits are lost: the dirty text stays on screen and Discard is Juan's explicit choice. Reopen if it shows with a real mouse back button.

### BUG-047 · A just-created (template) CLAUDE.md shows "Unsaved changes" but leaving the page does not ask
- Found on: T05.10 (QA round 1, exploration); the behaviour predates the ticket (dirty is `changed`, not `creating`, in ClaudeMdCard.tsx)
- Steps: `/projects/p-playground/context` (no CLAUDE.md), click Create CLAUDE.md (template appears, caption "Unsaved changes"), click Settings in the sidebar, or press Back.
- Expected: product spec says leaving with unsaved changes asks first; the caption says there are unsaved changes.
- Actual: leaves with no dialog; the template is lost. Once Juan types anything the guard works.
- Evidence: observed in browser, round 1
- Suggested severity: minor
- Status: ticketed as T05.12 (2026-11-01, tech lead): raised from minor to **major**: silent loss of unsaved content the card itself calls "Unsaved changes", against product/screens/project-context.md (leaving while unsaved asks first). Fix at the source: the dirty state sent to the leave guard is `changed || creating`, the same one the caption uses.

### BUG-048 · T07.08 browser step 3 names the wrong sim: `fx-working ask` does not move the card to Waiting
- Found on: T07.08 (QA round 1)
- Steps: `npm run dev:fixtures -- --port N --store default`, open `/projects/p-playground`, run `npm run fixture:sim -- fx-working ask`.
- Expected (ticket step 3): the card moves to Waiting and pulses.
- Actual: `ask` ends the turn with a plain question, the follower reads the session as finished, and the card goes to In review. `needs-input` (question plus `[NEEDS INPUT]`) is the one that waits; the app is right, the test-plan wording is off.
- Evidence: SSE snapshot after `ask` showed `t-working` as `finished`; with `needs-input` the pulse was measured (3 x 1.6 s).
- Suggested severity: trivial (fix the ticket text and `sim` help if it implies otherwise)
- Status: fixed in the plan (2026-11-01, tech lead): T07.08 browser step 3 now says `needs-input`; the app and the `sim` help (`ask` = plain question, ends the turn) are right. No ticket.

### BUG-049 · T10.02 a very long Assistant instructions text makes every Weekly sync message fail with "Not sent"
- Found on: T10.02 (QA round 1; reviewer note CR10.02-01 confirmed)
- Steps: `npm run dev:fixtures -- --port N --store default`; POST `/api/commands` `{type:"notebook.instructions", payload:{text:"X" x 33000}, expect:{instructions:""}}` (accepted); POST `/api/notebook/send` `{text:"hello"}` (202).
- Expected: the message is sent, or the instructions are refused when too long.
- Actual: the system prompt travels in argv; over the Windows ~32,000-character command-line limit the claude process never starts (the stub args log got no new line), and Juan's message is marked failed. Nothing is filed. Instructions of 100 characters work and appear in `--system-prompt`.
- Evidence: args log had 13 lines before and after the send; chat state shows `failed: true`; test-results/qa/T10.02/ in the T10.02 worktree.
- Suggested severity: minor (cap the instructions length in `notebook.instructions` or in the T10.04 editor, or pass the prompt by file or stdin)
- Status: ticketed as T10.06 (2026-11-01, tech lead), with CR10.04-01: T10.04's 20,000-character cap stays, but quote doubling and pre-cap text can still overflow argv, so the helper passes the system prompt with `--system-prompt-file` (temp file, deleted after the call); no clipping of Juan's text. Confirm the cap when T10.04 merges.

### BUG-050 · Task drawer: a Due change made less than 500 ms before Back (or a reload) is lost silently
- Found on: T06.04 (QA round 1; reviewer note CR06.04-01 reproduced)
- Steps: `npm run dev:fixtures -- --port N --store default`, open `/projects/p-playground`, click the card "Write onboarding checklist" (drawer opens, URL gets `?task=`), then within 500 ms of changing Due to another date press the browser Back button (reproduced in the browser by setting the date input and calling `history.back()` in the same tick; a reload inside the window loses it the same way).
- Expected: the date Juan chose is saved (Due also saves on blur, and 500 ms after the last change).
- Actual: the drawer closes and the card keeps the old date. The pending timer is cleared when DueField unmounts (TaskDrawer.tsx ~288) and no blur fires on a Back press. Escape on a field being edited reverts it by design, so only Back and reload lose the edit.
- Evidence: card text stayed "Nov 6" after a change to 2026-11-20 plus Back; reviewer's trace in the ticket's Code review section.
- Suggested severity: minor (narrow window, but a silent loss of an edit): on unmount, flush the pending draft instead of clearing the timer.
- Status: ticketed as T06.10 (2026-11-01, tech lead), raised from minor to **major**: silent loss of a user edit. Flush the pending Due on unmount and on `pagehide`; Escape still reverts.

### BUG-051 · Task drawer: the "Priority" label is regular weight, the other field labels are semibold
- Found on: T06.04 (QA round 1)
- Steps: open `/projects/p-playground?task=t-onboarding` and compare the labels Details, Move to, Project, Due with Priority (computed `font-weight`).
- Expected: the same label style on every field in the grid.
- Actual: Details, Move to, Due are `label` elements at 600; Priority is a `span` at 400 (see test-results/qa/T06.04/02-open-light.png and 02-open-light-360.png). Probably the Segmented's own label; the Add task dialog may show the same.
- Evidence: computed styles read in the browser (label 600, span 400, both 13 px).
- Suggested severity: trivial
- Status: merged into T06.10 (2026-11-01, tech lead): same drawer fields grid; match the Due label (13 px, 600), via Segmented if the handoff says so.

### BUG-052 · Assistant call fails with the generic failure when the instructions hold many quote characters (about 13,000 or more of the 20,000 allowed)
- Found on: T10.04 (QA round 1); confirms code-review finding CR10.04-01
- Steps: `npm run dev:fixtures -- --port N --store default`. POST `/api/commands` `{type:'notebook.instructions', payload:{text:'"'.repeat(N)}, expect:{instructions:<current>}}` (the server accepts it, 20,000 is the cap), then POST `/api/notebook/send` with `{text:'Hello #reply:{"reply":"ok","add":[],"newClients":[]}'}`, wait 3 s and read `store.notebooks[..].chat.messages` from `/api/state`.
- Expected: the Assistant answers, or Juan is told the instructions are too long for the call.
- Actual: N = 3,000, 6,000, 9,000, 12,000 answer "ok"; N = 16,000, 20,000 (and 10,000 `\"` pairs) leave Juan's message marked `failed` (the generic failure). 20,000 plain characters work. Windows doubles each `"` and backslash on the command line, so the `--system-prompt` argument passes the ~32,767-character limit.
- Evidence: scratch run output in the QA reply; not reachable with normal prose.
- Suggested severity: minor (pathological text; fix by counting escaped length in the cap, or passing the prompt in a file/stdin).
- Status: merged into T10.06 (2026-11-01, tech lead): same cause as BUG-049; the prompt goes by file, so quote count no longer matters.

### BUG-053 · A note typed over several lines shows on one line
- Found on: T10.04 (QA round 1)
- Steps: `/notebooks/weekly-sync`, press the pen on a note, replace the text with "Contract renewal moves to Q3." Enter "Second line", Save.
- Expected: the note keeps its two lines (the editor says Enter adds a line).
- Actual: the card shows "Contract renewal moves to Q3. Second line" (whitespace collapsed); the stored text keeps the newline.
- Evidence: test-results/qa/T10.04/05-past-weeks-expanded-light.png (Globex card), 03-editor-multiline-light.png.
- Suggested severity: trivial (use `white-space: pre-line` on the note text, or tell Juan newlines are not shown).
- Status: merged into T10.05 (2026-11-01, tech lead): it renders and copies the week's notes; note text keeps its line breaks (`white-space: pre-line`) on the page and in Copy as text.

### BUG-054 · A failed colour or Background runs save shows its error under the Name field
- Found on: T05.06 (QA round 1; code review CR05.06-02)
- Steps: `/projects/p-dashboards/context`; make `POST /api/commands` answer 422 `{error:"SERVER SAYS NO"}` (e.g. `page.route`); pick another colour (or Allow commands).
- Expected: the error appears next to the control that failed.
- Actual: the swatch reverts and the message shows under the Name field, away from the swatch.
- Evidence: test-results/qa/T05.06/cr0506-02-light.png (worktree dashboards-wt/T05.06)
- Suggested severity: minor (needs a refused save, which is rare; show the error under the control or as a toast).
- Triage (tech lead, 2026-11-01): already triaged by QA as minor (from CR05.06-02); merged into T05.06 as AC 7 (the ticket is reopened for QA05.06-01 in the same file).

### BUG-055 · A server crash mid-call leaves the Assistant prompt file (Juan's instructions) in <dataDir>/tmp, never swept
- Found on: T10.06 (QA round 1; code review CR10.06-01)
- Steps: `npm run dev:fixtures -- --port N --store default` with the stub; save instructions; `POST /api/notebook/send` with `#scenario:slow` in the text; after 1.5 s kill the server (`taskkill /PID <pid> /T /F`); list `<dataDir>/tmp/`; start the server again and list again.
- Expected: no prompt file remains, or the next start removes stale `prompt-*.txt`.
- Actual: `prompt-<uuid>.txt` (all instructions plus answer rules, plain text) stays across the restart. Juan's message also stays neither answered nor marked failed.
- Evidence: observed values in the T10.06 ticket, QA round 1.
- Suggested severity: minor (needs a crash or kill during a call; the folder is in the user-private data dir). Fix: sweep `prompt-*.txt` in `<dataDir>/tmp` at startup.
- Triage (tech lead, 2026-11-02): ticketed as T10.07 (minor, kept: Juan's instructions in plain text on disk). Startup sweep of `prompt-*.txt` older than 60 s, a second sweep 60 s later, and the orphaned unanswered message marked failed at startup so Try again works.

### BUG-056 · Up to 500 characters of Claude CLI output go into server.log as the failure reason
- Found on: T10.06 (QA round 1; code review CR10.06-02)
- Steps: make a helper call fail with CLI output (e.g. stub without `#reply`); read `<dataDir>/logs/server.log`.
- Expected: logs never hold Juan's text.
- Actual: `assistant call failed: <first 500 chars of the CLI output>`. Nothing from Juan's text or the prompt appeared in any case tested, but a future CLI that echoes the prompt in an error would reach the log.
- Evidence: T10.06 ticket, QA round 1 (item 7).
- Suggested severity: trivial (hypothetical today; shorten or classify the reason if the CLI ever echoes input).
- Triage (tech lead, 2026-11-02): merged into T10.07 (same file, same review): the Assistant's log lines carry the error kind and exit code, never the CLI's output.

### BUG-057 · A long unbroken word in a note (URL, token) overflows the Weekly page sideways
- Found on: T10.05 (QA round 1)
- Steps: `npm run dev:fixtures -- --port N --store default`; open `/notebooks/weekly-sync` at 360 px wide (also seen at 1280 px: the text runs past the card); Edit a Globex note, type 300 `x` characters with no space (or a long URL), Save.
- Expected: the note wraps inside its card (`overflow-wrap: anywhere` on the note text).
- Actual: the line runs far outside the card and the page gets a horizontal scroll (document scrollWidth 1881 at 360 px). Not caused by T10.05: with its `white-space: pre-line` rule disabled the overflow is the same (2217).
- Evidence: command-center/test-results/qa/T10.05/07-360-light.png (worktree dashboards-wt/T10.05)
- Suggested severity: minor (needs one very long word; fix in `.cc-notes__text`, a design-system rule, so register with the ux-designer like TR-020).
- Triage (tech lead, 2026-11-02): ticket T10.09 (with BUG-058: one CSS ticket, `overflow-wrap: anywhere` in cc.css; TR-023 to the ux-designer, not sent). Kept minor; 360 px reflow is an R-Q-5 bar.

### BUG-058 · A long unbroken word in an Assistant receipt or message runs out of the chat panel
- Found on: T10.03 (QA round 1)
- Steps: `npm run dev:fixtures -- --port N --store default`; open `/notebooks/weekly-sync`; send `Globex x #reply:{"reply":"ok","add":[{"client":"Globex","text":"N1 aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}],"newClients":[]}`; look at the receipt "Filed under Globex: N1 aaaa..." (the same with an 800-character word in the message bubble).
- Expected: the receipt and bubble wrap inside the panel (`overflow-wrap: anywhere`).
- Actual: the receipt text runs past the right edge of the panel, and the message log gets a horizontal scroll (log scrollWidth > clientWidth). With ordinary text there is no overflow at 360 px (document scrollWidth 360). The page-level overflow at 360 px in that run came from the note itself (BUG-057).
- Evidence: command-center/test-results/qa/T10.03/07-long-several-light.png (worktree dashboards-wt/T10.03)
- Suggested severity: minor (needs one very long word; fix in the ChatMessage receipt/bubble CSS, same family as BUG-057).
- Triage (tech lead, 2026-11-02): ticket T10.09 (merged with BUG-057; code blocks keep their own scroll). TR-023.

### BUG-059 · Disabled-with-reason buttons give the reason only through `title`
- Found on: T05.07 (QA round 1; code review CR05.07-04)
- Steps: `npm run dev:fixtures -- --port N --store default`; open `/projects/p-dashboards/context`, click in the CLAUDE.md editor and type; try to Tab to Archive project (header or card).
- Expected: keyboard and screen-reader users can find out why the button is unavailable (focusable with `aria-disabled` plus `aria-describedby`, or visible helper text).
- Actual: the button is `disabled`, so it is not in the Tab order and has no `aria-describedby`; the reason ("Save or discard your changes on this page first.") shows only as a mouse tooltip. Same pattern for CANNOT_SAVE_REASON on every saving control.
- Evidence: command-center/test-results/qa/T05.07/10-archive-waits-light.png (worktree dashboards-wt/T05.07)
- Suggested severity: minor (app-wide pattern, fix once for all disabled-with-reason controls).
- Triage (tech lead, 2026-11-02): ticketed as T13.06 (Button/IconButton `disabledReason`: `aria-disabled`, focusable, described; Archive and Delete project first) and T13.07 (every other call site); T13.02 gains AC 7 and depends on T13.07. Not folded into T13.02 alone: 28 files and a component contract change are too much for one sweep ticket. Assumed A pending TQ-005; TR-024 to the ux-designer, not sent.

### BUG-060 · Due dates: an opened "No due date" with no tasks shows an empty expanded control
- Found on: T06.07 (QA round 1; same as CR06.07-01)
- Steps: 1. `npm run dev:fixtures -- --port N --store default`, open `/due`. 2. Press the "No due date" disclosure (aria-expanded=true). 3. Set Show to "Acme Portal" (a project with no open tasks).
- Expected: some sign that the list is empty, for example a dashed line "Every open task has a date." (spec is silent).
- Actual: the disclosure stays expanded with count 0 and nothing below it, so it looks broken. The count "0 open tasks" is the only hint.
- Evidence: command-center/test-results/qa/T06.07/16-acme-none-open-light.png (worktree dashboards-wt/T06.07)
- Suggested severity: cosmetic (needs a product-owner wording decision)
- Status: open
- Triage (tech lead, 2026-11-09): fix now in T13.08 (scope 6): an open, empty "No due date" shows "No open tasks without a due date." in the existing empty-line style; copy assumed pending TR-034 (product owner, not sent).

### BUG-061 · Calendar spike: transcript token totals double-count streamed messages
- Found on: T09.03 (QA round 1)
- Steps: 1. Open `command-center/test-results/spikes/calendar-haiku-*.jsonl` (worktree dashboards-wt/T09.03). 2. Sum `message.usage` over all assistant lines, as `tests/spikes/calendar.mjs` does. 3. Compare with `modelUsage` in the same transcript or `data/logs/claude-calls.jsonl`.
- Expected: the printed "tokens (transcript, summed over its turns)" equals the CLI's own totals (Haiku cache write 52,989, cache read 103,282, out 1,035).
- Actual: the script prints 105,978 / 206,564 / 2,070 (exactly 2x), Sonnet 74,552 cache write (true 63,012), Opus 127,206 (true 63,054). The CLI writes the same assistant message (same message id and usage) 2 to 3 times. The ticket Evidence repeats these numbers ("75K to 127K cache tokens"; true 53K to 63K).
- Evidence: test-results/spikes/*-console.txt and the three .jsonl files in dashboards-wt/T09.03/command-center
- Suggested severity: minor (spike script and Evidence wording only; costs and times are right). Fix: de-duplicate by `message.id` in the script and correct the Evidence column.
- Status: ticketed
- Triage (tech lead, 2026-11-02): ticket T09.06 (script counts each `message.id` once, prints the CLI's totals beside it, adds `--repeat`). T09.03 Evidence corrected in the plan (correction note, numbers above). Feeds T09.07 (busy-day re-run with Juan).

### BUG-062 · Cross-lane drop just below a card's centre lands one slot above
- Found on: T06.07 (QA round 1, Regression note; drag layer from T06.02/T06.08, not touched by T06.07)
- Steps: `npm run dev:fixtures -- --port N --store default`, `/projects/p-playground` at 1800 px; with a real mouse drag "Fix login copy" into In review several times, releasing with the pointer just below a card's centre.
- Expected: the card lands right below that card (DragBoard `settle()`: below the centre means below; R-TASK-5(a)).
- Actual: in some of the repeated drops it landed one slot above the pointer. Not counted, no trace.
- Evidence: QA note in T06.07 (QA round 1); 17-drag-after-light.png shows a correct drop only.
- Suggested severity: major until disproved (drag is a hard requirement).
- Status: ticketed
- Triage (tech lead, 2026-11-02): the centre rule is intended (code and R-TASK-5(a)); landing above it is a bug. Ticket T06.11: reproduce first with a real-mouse `@drag` test repeated 10 times at two sizes and under load, fix in DragBoard if it fails, close as not reproduced if it does not.

### BUG-063 · Drawer chat: caption "Claude desktop imports a copy of this conversation." is missing beside Open a copy in Claude
- Found on: T08.02 (QA round 1, also CR08.02-01).
- Steps: open /general?task=t-kevin on fixture data, send one message, look at the buttons under the Claude panel.
- Expected: CR-003 (product/screens/task-drawer.md line 27) puts the caption "Claude desktop imports a copy of this conversation." next to Open a copy in Claude.
- Actual: the button shows with no caption (src/features/drawer/TaskConversation.tsx).
- Evidence: test-results/qa/T08.02/07a-replying-light.png in the T08.02 worktree.
- Suggested severity: minor.
- Status: open
- Triage (tech lead, 2026-11-09): closed, fixed: T08.02 round 2 added the caption with aria-describedby (QA round 2 pass); merged with T08.02.

### BUG-064 · A long prompt whose percent-encoded link passes 32,767 characters answers 500 "spawn ENAMETOOLONG"
- Found on: T07.04 (QA round 1, also CR07.04-01).
- Steps: `npm run dev:fixtures -- --port N --store default`; on a real Windows machine (not the opener log), Add task on Playground with about 5,000 CJK characters in Details, tick "Start a Claude conversation for this task", press "Add and start in Claude". Measured without launching anything: CJK 3,000 characters opens, CJK 14,000 throws `spawn ENAMETOOLONG` (126,062-character link); the limit is about 3,600 CJK characters or 10,000 to 11,000 punctuation characters.
- Expected: "Couldn't start Claude: the task is too long for Claude desktop to open; shorten the details" (422, task stays Pending), or the cap also counts the encoded length.
- Actual: `server/host/opener.ts` says it never throws, but `spawn` throws synchronously inside the promise, so `open()` rejects and the router answers 500 `{error:"spawn ENAMETOOLONG"}`; the card line reads "Couldn't start: spawn ENAMETOOLONG" and the toast "spawn ENAMETOOLONG" with no "Couldn't start Claude:" prefix. The task stays Pending and nothing is lost.
- Evidence: test-results/qa/T07.04/cr0701-500-light.png (the 500 faked in the page; the throw reproduced with a stand-in executable) in the T07.04 worktree.
- Suggested severity: minor.
- Status: fixed on ticket/T07.04 at c5f5e01 (verified QA round 2, 2026-11-08); closes when the branch merges

### BUG-065 · Drag: under heavy machine load an in-lane drop can still land one slot above the pointer
- Found on: T06.11 (QA round 2, 2026-11-08; Juan accepted the ticket with this known gap).
- Steps: run `npx playwright test -g "reorder down and to the bottom of a lane" --repeat-each 60` in the T06.11 worktree while six busy loops and a second Playwright run are going; expect a miss in roughly 1 of 50 to 200.
- Expected: the card lands just below a target when released 8 px below its centre, every time.
- Actual: on a saturated machine the card lands one slot above (the BUG-062 symptom). Idle: 0 misses in 50 real-mouse drops and 80 of 80 repeats.
- Likely cause: the final slot is judged from a rectangle read while neighbouring cards are still animating. Suggested fix: re-judge at release against the settled layout.
- Evidence: T06.11 ticket, QA section; scratch script qa.mjs.
- Suggested severity: minor (load-only, correctable by nudging the card); drag is a hard requirement, so fix before release.
- Status: ticketed 2026-11-08 → T06.12 (new, agent-ready; T13.05 depends on it). Not T13.01: that waits on T09.02 and is about budgets, not the drop rule.

### BUG-066 · Hooks installer says "isn't valid JSON" for a settings file that is valid JSON of the wrong shape
- Found on: T12.03 (QA round 1, 2026-11-08; same as code-review note CR12.03-01).
- Steps: with a Claude home whose settings.json holds `[1,2]`, `{"hooks":"nope"}` or `{"hooks":{"Stop":"x"}}` (all valid JSON), start the fixture server with no `meta.hooks` (`GET /api/machine`, row `hooks`).
- Expected: a reason that matches the cause, for example "settings file isn't in the shape Claude uses" (copy to come from the flow).
- Actual: row state `cant-read`, reason "Can't install: settings file isn't valid JSON". The file is untouched (sha256 unchanged), so it is safe, but a user who opens the file sees valid JSON and is misled.
- Evidence: T12.03 ticket, QA round 1.
- Suggested severity: minor.
- Status: ticketed 2026-11-08 → T12.05 (Scope, AC 6): new reason "settings file isn't in the format Claude Code uses"; copy pending TR-028 (product owner, not sent).

### BUG-067 · e2e: "T06.04 @drag opening the drawer does not break dragging or the Move menu" fails in full runs (Move menu not visible after a drag)
- Found on: the full `CC_E2E_WORKERS=2 npm run verify` of T06.11 and of v1 afterwards (2026-11-08).
- Steps: `CC_E2E_WORKERS=2 npm run verify` in a checkout of v1; the spec passes 8 of 8 when run alone.
- Expected: after the drag, clicking "Move Fix login copy" opens the menu.
- Actual: `tests/e2e/drawer.spec.ts:235` times out at 10 s on `getByRole('menu')` toBeVisible, at the same position in both full runs.
- Evidence: ticket BUG-067 (Evidence section).
- Root cause: test race, not a product bug. dnd-kit swallows clicks for 50 ms after a drag ends; the test clicked 38 ms after mouse-up on a fast run.
- Suggested severity: major until disproved (drag is a hard requirement); disproved, the product is fine.
- Status: fixed on ticket/BUG-067 at 209383e (test change); merged into v1

### BUG-068 · A failed background start shows its error four times and announces it three times
- Found on: T07.05 QA round 1 (2026-11-08).
- Steps: run the app with `CC_CLAUDE_BIN` pointing at a missing file (`CC_FIXTURE_CLAUDE_BIN=C:/nonexistent/claude.exe` with `dev:fixtures`). Add a task in Playground, open it, More options, In the background, Start in Claude.
- Expected: one clear message (the dialog line), or the dialog line plus one toast.
- Actual: "Couldn't start Claude: the Claude CLI wasn't found. See Settings → Machine." appears in the dialog, in a toast, in the drawer's Claude box and on the board card; three `status`/`alert` regions carry the text, so a screen reader announces it three times.
- Evidence: `command-center/test-results/qa/T07.05/06b-cli-missing-light.png` in the T07.05 worktree.
- Suggested severity: minor (accessibility noise, no loss of function).
- Status: ticketed 2026-11-08 → T07.07 (AC 10): one surface and one live region per start failure (the dialog, else the drawer line; one toast only from the Add task checkbox). Chosen over T07.10 because T07.07 builds the failure line and edits the same start code; T07.10 handles question and finish toasts.

### BUG-069 · Focus drops to BODY after confirming Archive, Unarchive or Delete project
- Found on: T07.09 QA round 1 (2026-11-08). Not caused by T07.09 (no focus code in its diff); it comes from T05.07 and T05.08.
- Steps: fixture server (`npm run dev:fixtures -- --port 5295 --store default`); open /projects/p-dashboards, Archive project, confirm; read `document.activeElement`. Same after Unarchive project, and after Delete project (page goes to Home).
- Expected: focus lands on a sensible control (WCAG 2.4.3), for example the page heading or the new Unarchive button.
- Actual: `document.activeElement` is BODY.
- Evidence: T07.09 QA round 1 (scripted focus reads).
- Suggested severity: minor (the 2026-10-21 ruling treats focus lost to body as blocking on a component a ticket ports; this predates T07.09, tech lead to decide).
- Status: fixed on ticket/BUG-069 at 0d9aacb (focus goes to `#cc-main` after the page changes); merged into v1

### BUG-070 · Escape or Cancel while Archive or Delete is stopping runs closes the dialog, but the command still completes
- Found on: T07.09 QA round 1 (2026-11-08).
- Steps: delay POST /api/commands by 2 s (page.route), open Archive project on a project with a live background run, press Archive project, press Escape within a second.
- Expected: the dialog stays until the work ends (confirm is busy), or Escape really cancels.
- Actual: the dialog closes at once; one project.archive was already sent and the project is archived 2 s later, so Escape looks like a cancel but is not. Window up to about 3 s, only with live runs.
- Evidence: T07.09 QA round 1 busy-state script (dialog count 0 after Escape, one POST, "Archived Playground" toast).
- Suggested severity: minor.
- Status: fixed on ticket/BUG-069 at 0d9aacb (dialog stays open and busy while the command is in flight); merged into v1

### BUG-071 · Archive or Delete dialog cannot be closed if the command request never answers
- Found on: BUG-069 QA round 1 (2026-11-08); from CR-BUG-069-01.
- Steps: open a project, page.route('**/api/commands', () => {}) so it never answers, press Archive project in the dialog, wait 8 s, press Escape.
- Expected: after a long timeout the dialog frees up (unreachable toast) or can be closed.
- Actual: dialog stays open and busy until the page is reloaded (`postCommand` has no timeout).
- Evidence: BUG-069 QA scratch script, "HANG dialog visible after 8s + Escape: true".
- Suggested severity: minor (needs a half-open connection); fix with a ~30 s AbortSignal.timeout in `postCommand`.
- Triage (tech lead, 2026-11-09): fix now in T13.08 (scope 4): `postCommand` gives up after 30 s and answers unreachable, so the dialog frees.

### BUG-072 · Header Close in the Archive and Delete dialogs looks enabled but does nothing while busy
- Found on: BUG-069 QA round 1 (2026-11-08); from CR-BUG-069-02.
- Steps: confirm Archive project on a project with a live run (slow command), click the X.
- Expected: Close looks disabled and gives the same reason as Cancel.
- Actual: no visual change, no title, no aria-disabled (Cancel has them).
- Evidence: test-results/qa/BUG-069/busy-delete-light.png in the worktree.
- Suggested severity: minor.
- Triage (tech lead, 2026-11-09): fix now in T13.08 (scope 5): Dialog `closeReason` prop puts the header Close on the focusable disabled-with-reason pattern while busy; TR-033 (ux-designer, not sent).

### BUG-073 · After a failed reply the task still moves to In progress with no run
- Found on: T07.06 QA round 2 (2026-11-09).
- Steps: npm run dev:fixtures -- --port 5291 --store default; open /projects/p-playground?task=t-needs-input; type `please #scenario:error` in "Your answer"; Enter; wait 2 s.
- Expected: toast "Couldn't send your reply" and the task stays Waiting for you with the box and your text (what respond.spec.ts asserts, immediately after the toast).
- Actual: the toast shows and the box keeps the text at first, but about 1.5 s later the task moves to In progress ("Moved to In progress by Claude" in History), the box disappears and focus goes to the drawer h2. Likely cause: the stub writes the user line to the transcript before failing, and the transcript watcher reads that as activity. A real failing resume (for example "No conversation found") may not write anything, so this may only be a stub artifact; worth a look at what the watcher does after a run exits non-zero (see TQ-006).
- Evidence: test-results/qa/T07.06/err-click-light.png in the worktree.
- Suggested severity: minor.
- Triage (tech lead, 2026-11-09): deferred to T13.04 (with Juan): likely a stub artifact (the stub writes the user line before failing); T13.04 checks a failed `--resume` with the real CLI and, if the task still moves, a bug ticket follows. Not worth changing the follower on stub evidence alone.

### BUG-074 · After "Show earlier messages" the drawer log jumps to its top
- Found on: T07.07 QA round 1 (2026-11-09).
- Steps: npm run dev:fixtures -- --port 5285 --store default; run npm run fixture:sim -- fx-working work 40 times; open /projects/p-playground?task=t-working; scroll the log to the top; click "Show earlier messages".
- Expected: the message that was at the top stays in view and the earlier ones appear above it.
- Actual: the log ends at scrollTop 0 on the earliest message of the whole conversation (scrollHeight 1476 to 2740), so Juan loses his place.
- Evidence: test-results/qa/T07.07/after-show-earlier-light.png in the worktree (dashboards-wt/T07.07/command-center).
- Suggested severity: minor.
- Status: fixed on ticket/T07.07 in a783212; verified in QA round 2 (2026-11-09): scrollTop equals the added height, the same line stays at the same offset.
- Triage (tech lead, 2026-11-09): closed, fixed on ticket/T07.07 (a783212), verified QA round 2, merged with T07.07.

### BUG-075 · The failure line says "Couldn't start Claude" on an In review card after a run that worked
- Found on: T07.07 QA round 1 (2026-11-09), CR07.07-04.
- Steps: start Fix login copy In the background with the prompt ending #scenario:error-midway (the card goes to Waiting for you with "Claude stopped with an error: ... Respond to continue."); in the drawer set Move to to In review.
- Expected: wording that is true for a run that started and worked (for example the "Claude stopped with an error: ‹reason›" line without "Respond to continue").
- Actual: the alert reads "Couldn't start Claude: The stub failed after working (#scenario:error-midway)."
- Evidence: test-results/qa/T07.07/failed-in-review-light.png in the worktree (dashboards-wt/T07.07/command-center).
- Suggested severity: minor.
- Triage (tech lead, 2026-11-09): fix now in T13.08 (scope 1): the line reads "Claude stopped with an error: <reason>." on any status other than Pending (start failed) and Waiting (keeps "Respond to continue"); TR-030 amended with this variant (not sent).

### BUG-076 · Settings: pressing the "Claude CLI not found" status line again does not refocus Machine
- Found on: T12.01 (QA round 1; same as code review note CR12.01-03).
- Steps: start with `CC_FIXTURE_CLAUDE_BIN` pointing at a missing file, open `/`, click the sidebar line "Claude CLI not found" (lands on `/settings#machine`, Machine focused), then click the same sidebar line again.
- Expected: Machine is scrolled to and focused again.
- Actual: the URL stays `/settings#machine` and focus goes to `#cc-main`.
- Evidence: scratch script output in the QA run (no screenshot); `test-results/qa/T12.01/03-cli-missing-light.png` shows the first landing.
- Suggested severity: minor.
- Triage (tech lead, 2026-11-09): fix now in T13.08 (scope 2): the Settings hash effect also keys on the location key, so following the same link again refocuses Machine.

### BUG-077 · Claude desktop writes no session records any more: Machine says "not installed", record linking is dead, `desktopSessionId` is never filled
- Found on: T13.04 (live check with Juan, 2026-11-18), Evidence steps 1 and 4.
- Steps: with the current Claude desktop app (Windows, Microsoft Store install) and hooks installed, Start in Claude on a task and press send; open Settings → Machine; look for `claude-code-sessions/**/local_*.json` under `%APPDATA%\Claude` and `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude`.
- Expected: the desktop app writes a session record (R-OS-2, R-CL-11), the task stores both ids (R-CL-12), Machine reports the desktop app found, and Respond opens `claude://claude.ai/epitaxy/<local_id>` (R-CL-30).
- Actual: no record is written in either folder. Machine reports the desktop app "not installed" while it works. The task links through the `SessionStart` hook with `cliSessionId` only; `desktopSessionId` stays empty, so Respond falls back to `claude://resume?session=<cli id>`, which did open the same conversation (T13.04 step 4). The record match and the desktop-id back-fill (CR07.02-02) never run.
- Evidence: T13.04 Evidence (task history in `cc-store.json`, hook log in `data/logs/server.log`); Juan's screenshots 215849 and 220048.
- Suggested severity: minor (the core loop works through hooks; the Machine line is wrong).
- Triage (tech lead, 2026-11-18): deferred to v2, no v1 code change (TQ-008 = A, Juan 2026-11-18). Reasons: the loop works (hooks link at once; the follower also keeps the transcript-scan fallback, `listDesktopTranscripts`, for a launch without hooks, unverified with the real app); Respond's resume fallback opens the same conversation; v2 (Electron, sessions in the app, Juan 2026-11-18) drops the desktop hand-off, so new record-format or detection code would be thrown away. REQUIREMENTS.md R-OS-2, R-CL-11, R-CL-12 and R-CL-30 get a dated note recording the observed behaviour. Known v1 gap: Settings → Machine reads "not installed" for a working desktop app. If Juan wants it fixed in v1 (TQ-008 B), a small ticket detects the app by its data folder or its `claude:` handler instead of by records.

### BUG-078 · After a drawer reply to a background run, the card bounces back to Waiting for you for a few seconds
- Found on: T13.04 (live check with Juan, 2026-11-18), Evidence step 5.
- Steps: start a task In the background (More options) with a prompt that makes Claude ask; when the card is in Waiting for you, open the drawer and send a reply.
- Expected: In progress → In review (or Waiting again only for a new question).
- Actual: In progress → Waiting for you (21:45:48, about 6 to 8 s while the new `claude -p --resume` process started) → In progress → In review (21:45:59). Cause from the code: the reply (`server/claude/runs.ts`) moves the task to In progress and clears `session.question`, but the transcript's tail is still the old question until the resumed process writes the new user line, so the next follower poll (`server/claude/follower.ts` `transition`) derives Waiting again. That move also raises a `question` event, so by the code a "Claude asked" toast (and a Windows notification when they are on) fires for the old question; not recorded in the evidence.
- Evidence: T13.04 Evidence step 5 (task history in `cc-store.json`).
- Suggested severity: minor (self-corrects in seconds, but a spurious question alert on every drawer reply).
- Triage (tech lead, 2026-11-18): ticket T13.10 (agent, S): the reply records when it was sent and the follower ignores a transcript whose last activity is not newer than that. Goes before T13.05 (TQ-007 = A, Juan 2026-11-18). Not merged into T13.09 (in progress, test-only scope).

### BUG-079 · e2e: "T13.02 reduced motion: no LiveDot, skeleton or drawer animates" failed once in a full run with net::ERR_NO_BUFFER_SPACE
- Found on: ticket T13.09, first of three `npm run verify` runs (2026-11-18), with another worktree running its own e2e at the same time.
- Steps: `npm run verify` at default workers (12) while a second full e2e runs on the machine.
- Expected: `page.goto('/__ds')` loads.
- Actual: `page.goto: net::ERR_NO_BUFFER_SPACE at http://127.0.0.1:<port>/__ds` (`tests/e2e/a11y.spec.ts:564`); the other 660 tests passed. The same test passed in the next two runs.
- Cause: not found. ERR_NO_BUFFER_SPACE is Windows running out of socket buffers (many Chromium and dev-server connections at once); no test logic is involved.
- Suggested severity: minor; seen once. Not fixed by T13.09 (not one of its three flakes).
- Triage (tech lead, 2026-11-19): merged into T13.11 (e2e flake hunt, AC 3), before T13.05.

### BUG-080 · e2e: "T05.07 screenshots of the archived board ... in dark" failed once in a full run (Unarchive project not found within 10 s)
- Found on: ticket T13.09, third of three `npm run verify` runs (2026-11-18), with another worktree's e2e running at the same time.
- Steps: `npm run verify` at default workers.
- Expected: after `page.goto(.../projects/p-oldsite)`, the "Unarchive project" button shows.
- Actual: `tests/e2e/archive.spec.ts:224` timed out at 10 s with the element not found; the other 660 tests passed. The same test passed in the other two runs and in earlier ones.
- Cause: not found. Each test starts its own dev server, so the first page load after start is the slowest step under load (cold module serving); not confirmed with a trace.
- Suggested severity: minor; seen once. Not fixed by T13.09 (not one of its three flakes).
- Triage (tech lead, 2026-11-19): merged into T13.11 (e2e flake hunt, AC 3), before T13.05.

### BUG-081 · v1 at 7f363e5: `npm run typecheck` fails in `src/ds/ds.types.test.ts` (17 errors) after the v2 design system landed
- Found on: ticket T13.11 (2026-11-19, unattended run), first `npm run verify` in a worktree off v1 at 7f363e5.
- Steps: `npm run typecheck` in `command-center/` at 7f363e5 (21783ac and the T13.11 branch on it are fine).
- Expected: typecheck passes (R-Q-6).
- Actual: `ds.types.test.ts` lines 85 to 108: `Type 'false' does not satisfy the constraint 'true'`. Commit 6952e48 (TR-036, v2 design) changed `design/system/project/components/index.d.ts`, `bundle.js` and tokens; the `Same<..., DS.XProps>` checks of the v1 components no longer match.
- Cause: not investigated (design source changed under the v1 app; outside T13.11). Needs the tech lead: either sync the v1 `src/ds` types and tokens to the new design system, or pin the test to the v1 design files.
- Suggested severity: major for T13.05: v1 `verify` is red at 7f363e5 regardless of e2e flakes. T13.11 ran its verify runs on its branch rebased onto 21783ac.
- Status: fixed on ticket/T13.11 (2026-11-19): came from the designer's 6952e48 (v2 design system). Ported T16.01's `Omit` lines in ds.types.test.ts and its 4 icons in `src/ds/icons.ts`; typecheck, lint and `vitest run src/ds` pass. Merges with v1 when T13.11 does.
- Status (v2, 2026-11-22): fixed on bug/BUG-081-v2 (19 errors at f2f19ec). Causes: the port lacked the design's `pause` icon (it cascaded into every `icon` prop) and the Tag `warning` tone (both ported, with the `.cc-tag--warning` rule); the design Composer has TR-041 paused-row props the app does not port yet (Omit on the design side, comment names TR-041); the TR-038 `keysDescription` Omit is dropped because index.d.ts now has it. `typecheck`, `lint`, `vitest run src/ds` pass.

### BUG-082 · A reply that fails after Claude took the prompt still moves the card to In progress a few seconds later
- Found on: ticket T13.11 (2026-11-19), while finding why "T07.06 a reply that fails keeps the text and shows the reason" failed 12 of 30 under load.
- Steps: reply to a background task whose resumed `claude` writes the new user line to the transcript and then exits with an error (the stub's `#scenario:error` did this until T13.11 changed it for resumes).
- Expected: the reply is refused (422), the text stays, the card stays in Waiting for you.
- Actual: the 422 is shown, then the follower's next poll (3 s) reads the transcript ending with a user line as "Claude is working" and moves the card to In progress; the reply box unmounts and the error goes with it. Nothing is running. `unsent` in `server/claude/runs.ts` does not set `repliedAt` or otherwise tell the follower.
- Cause: found (follower `transition` has no way to know the run failed; the failed-run record `session.failed` is written only for runs that ended after the grace period).
- Not fixed in T13.11: not a small change (runs.ts and follower.ts, a product rule on what a failed reply leaves behind). A real CLI that cannot resume writes nothing, so the visible case is a failure after the prompt was taken. T13.11 made the e2e stub write nothing for a failed resume, which is what the product comment ("a session that cannot be resumed fails within this") describes.
- Suggested severity: minor.

### BUG-083 · Prose lists show no bullets or numbers in the app
- Found on: T16.01 (32f12fe), /__ds Session atoms, "Prose: headings, lists...".
- Steps: open /__ds, scroll to Session atoms, look at the lists under "Heading three".
- Expected: bullets and numbers (a list in Claude's chat text must read as a list).
- Actual: no markers (list-style none from the app's CSS reset); `.cc-prose ul, ol` in bundle.css sets only margin and padding. The engineer and reviewer noted it.
- Evidence: command-center/test-results/qa/T16.01/atoms-light.png in the T16.01 worktree.
- Suggested severity: minor; fix in T16.02 (markdown rendering) with `list-style: disc` and `decimal` on `.cc-prose ul/ol`, after checking with the designer.
- Status: merged into T16.02 round 3 (QA16.02-06: `.cc-prose` list markers; the canvas has no list reset, so markers are the design intent) · tech-lead 2026-11-22


### BUG-084 · Note toggle "Tell Claude what to do instead" is 28px tall, under the 44px target
- Found on: T16.08 (QA round 1).
- Steps: open http://127.0.0.1:5288/__ds (T16.08 branch), section "Claude cards", measure the button "Tell Claude what to do instead" in any pending card (also "Tell Claude what to change" in the plan card).
- Expected: touch target at least 44px like the other card buttons (project rule), or an explicit design exception.
- Actual: height 28px at 1440 and at 360 (Allow once, Always allow, Deny are 44px). It is a link-style button; the bundle CSS also has it small, so it may be the designer's intent.
- Evidence: command-center/test-results/qa/T16.08/claude-cards-dark-360.png (T16.08 worktree and main checkout).
- Suggested severity: minor; ask the designer, then add min-height or padding.

### BUG-085 · Migrated background tasks lose the model, transcript and open-a-copy in the v1 drawer
- Found on: T15.01 (round 1 QA), commit 8b9be37. Related: CR15.01-01 and CR15.01-02.
- Steps: start the app on a v4 store holding a linked background task (e.g. Juan's t_play1, session.model "Opus 5.5", cliSessionId set); open /projects/p_play?task=t_play1.
- Expected: the drawer looks as before (Model "Opus 5.5", conversation transcript, open a copy working).
- Actual: after the v4 to v5 migration the task session is kind app and no longer holds model or cliSessionId (they live on the record), so the v1 drawer shows Model "Not known yet" and the cliSessionId-based transcript section (TaskDrawer.tsx:218), transcript route and open-session code no longer see these tasks. The spec says to keep only appSessionId, folder, prompt, startedAt, question, askedAt, finalText, stopped, manualMoveAt.
- Evidence: command-center/test-results/qa/T15.01/drawer-light.png in the T15.01 worktree.
- Suggested severity: minor while v2 is not used daily; it must be resolved by T15.06/T15.07 (read from the record) before Juan runs v2 on his real store.
- Triage (2026-11-25, tech-lead): ticket **T18.06** (E18, with BUG-097): the drawer's Session details read the app session record (Folder, View, Permissions, Model, Started; product `changes-to-v1.md` task-drawer row). T19.01 now depends on T18.06, so it is fixed before Juan's real store. The v1 transcript and open-a-copy are gone by design in v2 (the conversation is on the session page).

### BUG-086 · The Move menu opens after a keyboard drag is dropped with Space
- Found on: T16.10 (round 1 QA), commit 816806b. Also reproduced on the v1 checkout (c5beb3f), so it is not caused by T16.10.
- Steps: open /projects/p-playground at 1800 px; focus the first card's grip; press Space (drag starts), ArrowDown, Space (drops).
- Expected: the card is dropped and focus stays on the grip with no menu.
- Actual: the drop works ("Dropped Write onboarding checklist in Pending, position 2 of 4.") but the Move menu then opens (grip `aria-expanded=true`, 8 items listed), most likely the Space key-up arriving as a click on the grip.
- Evidence: command-center/test-results/qa/T16.10/04-after-kbd-drop-dark.png (T16.10 worktree).
- Suggested severity: minor (keyboard users must press Escape after every drop).
- Triage (2026-11-25, tech-lead): ticket **T16.25** (E16, S): swallow the click that the Space keyup makes after a keyboard drop or cancel; the Move menu still opens by pointer and its keyboard way; every `@drag` test unchanged. Also on v1; v1 gets it with v2.

### BUG-087 · Prompt text sanitising leaves some invisible and bidi format characters
- Found on: T15.05 (round 1 QA), commit 8767178.
- Steps: in `server/claude/sdk/prompts.ts` call `sanitise()` (or `canUseTool('Bash', { command })`) with a command containing U+061C (Arabic letter mark), U+206A to U+206F (deprecated format controls), U+180E, U+FFF9 to U+FFFB, U+FFFC, U+034F, U+3164, U+115F, U+FFA0, U+FE0F or U+E0100 (variation selector), and read `summary`, `input` and the question line.
- Expected: invisible and direction-changing characters like the ones already removed (U+200B to U+200F, U+202A to U+202E, U+2066 to U+2069, the tag block) are removed from everything shown.
- Actual: all of those survive in the shown text. U+061C is a bidirectional control (it changes how neighbouring digits and punctuation order), so it is the same class as the ones the CR15.05-03 fix strips. ESC and every other C0/C1 control, ZWSP/ZWNJ/ZWJ, LRM/RLM, LRE to RLO, LRI to PDI, WJ, BOM, LS/PS, soft hyphen and the tag block were checked and are removed. Also: an 8-bit C1 CSI (U+009B) is removed but its parameters stay as text ("a31mb").
- Evidence: observed values in the T15.05 QA round 1 section.
- Suggested severity: minor (spoofing needs a hostile tool input; add U+061C, U+206A to U+206F, U+180E, U+FFF9 to U+FFFC to the CONTROL class).
- Triage (2026-11-20, tech-lead): ticket T15.09 (AC 1 to AC 3), before T16.03 shows prompts. Also strips U+034F, the Hangul fillers and variation selectors 17 to 256, and the 8-bit CSI with its parameters; U+FE0F stays.

### BUG-088 · A web-fetch or web-search permission prompt does not show the URL or query in its summary
- Found on: T15.05 (round 1 QA), commit 8767178.
- Steps: `canUseTool('WebFetch', { url: 'https://example.com/a?token=1' })` and `canUseTool('WebSearch', { query: 'abc' })` in the prompt registry; read `pending(...)[0].summary`.
- Expected: the summary says what Juan is approving (the full URL, the query).
- Actual: both summaries are "Searching the web" (from `describeTool`, as the ticket's Scope says for other tools). Only the one-line question shows the host or the query; the full URL is only in the `input` copy. Unknown tools read "Using ‹name›" with the input only in `input`.
- Evidence: observed values in the T15.05 QA round 1 section.
- Suggested severity: minor now (no card yet); E16 must show `input` for these tools or the summary should carry the URL and query.
- Triage (2026-11-20, tech-lead): ticket T15.09 (AC 4 to AC 7): the summary carries the full URL, the query, Read/Glob/Grep/NotebookEdit paths and an unknown tool's input as capped JSON; T16.03 now depends on T15.09.

### BUG-089 · A question reply with only some of the answers, or none, is accepted
- Found on: T15.05 (round 1 QA), commit 8767178.
- Steps: a `#scenario:question` prompt with two questions; `answer(sessionId, promptId, { answers: { 'Which layout do you want?': 'Keep it' } })`, or `{ answers: {} }`.
- Expected: refused (400) until every question has an answer, or a documented rule that skipping is allowed.
- Actual: `{ ok: true }`; the prompt is resolved and Claude receives `answers` with the missing questions absent (or empty).
- Evidence: observed values in the T15.05 QA round 1 section.
- Suggested severity: minor (the card in E16 or the route in T15.07 can require all answers; the registry then need not).
- Triage (2026-11-20, tech-lead): ticket T15.09 (AC 8 to AC 10): the registry refuses with 400 C-Q-1 "Answer every question to send." (product rule: `product/v2/flows/answer-claude.md`, no Skip), so every caller is covered; the card's disabled Send stays T16.03.

### BUG-090 · A question answer made only of invisible characters counts as answered
- Found on: T15.09 (round 1 QA), commit 4a29ee8.
- Steps: a one-question `AskUserQuestion` prompt in the prompt registry; `answer(sessionId, promptId, { answers: { 'Q?': '\u200b' } })` (also U+3164, U+2063, U+034F).
- Expected: refused with 400 "Answer every question to send." like `'  '`, because Juan sees nothing he typed (an "Other" with no visible text should not count, `answer-claude.md` AC 7).
- Actual: `{ ok: true }`, the prompt resolves and Claude receives the invisible string as the answer. `readAnswers` tests `value.trim()`, which does not remove these code points.
- Evidence: scratch vitest probe in the T15.09 QA round 1 section (observed `{"ok":true}`, pending 0).
- Suggested severity: minor (needs the card to send invisible text, e.g. a paste; the card in T16.03 can also trim with `sanitise`; fix would be `sanitise(value).trim()` in the `answered` check).
- Triage (2026-11-21, tech-lead): ticket **T15.12** (AC 1 to AC 3), with CR15.09-01 (long tool names); `prompts.ts` only, parallel with T15.10; T16.03 now depends on it.

### BUG-091 · Variation selector, a lone combining mark and the braille blank still count as a visible answer
- Found on: T15.12 (QA round 1), commit 352a432.
- Steps: scratch vitest probe in the prompt registry, one-question `AskUserQuestion`; `answer(sessionId, promptId, { answers: { 'Q?': String.fromCodePoint(cp) } })` for U+FE0F, U+0301, U+2800.
- Expected: refused with 400 "Answer every question to send." (Juan sees nothing), as for U+200B, U+3164, U+2063, U+034F, U+115F, U+FFA0.
- Actual: `{ ok: true }`, prompt resolves (pending 0). `sanitise`'s CONTROL class does not cover these.
- Evidence: `test-results/qa/T15.12/probe.txt` in the T15.12 worktree.
- Suggested severity: minor (needs the card to send such text; outside T15.12's four code points; extending CONTROL changes every sanitised text, so a tech-lead call).
- Triage (2026-11-25, tech-lead): merged into **T16.24** with BUG-110: a separate `hasVisibleText` (shared by the card and the server) also ignores variation selectors, U+2800 and combining marks; `sanitise` (all shown text) is unchanged.

### BUG-092 · Two e2e tests time out when the machine is busy with other suites
- Found on: T15.12 (QA round 1), `npm run verify` run while other engineers' Playwright suites ran.
- Steps: `npm run verify` in the T15.12 worktree under load (run took 10.9 min).
- Expected: green.
- Actual: `drawer.spec.ts:261` (T06.05 delete and Undo keep position; `expect(before).toContain('Fix login copy')` failed) and `settings.spec.ts:57` (T15.02 Machine CLI version; `locator.click` 30 s timeout). Both pass when run alone.
- Evidence: `test-results/qa/T15.12/verify.txt`, `rerun-2.txt`.
- Suggested severity: minor (flake under load, unrelated to the ticket).
- Triage (2026-11-25, tech-lead): ticket **T19.05** (E19, M, test-only) with the load-only failures that recur in every v2 verify (respond T07.06, drag T06.02, project-sessions T16.05, command-bar T11.02, ds-gallery T03.12, pty "processes left"). T19.01 depends on it.

### BUG-093 · A session of an archived project still takes Send, Stop and PATCH (and reopens after close)
- Found on: T15.07 (QA round 1), commit f58b9d7.
- Steps: `npm run dev:fixtures -- --port 5286 --store default`. `POST /api/sessions` `{"owner":{"kind":"project","projectId":"p-dashboards"},"prompt":"hold #scenario:slow"}`; `POST /api/commands` `project.archive` for `p-dashboards`; then `POST /api/sessions/<id>/send` `{"text":"y"}`; then `POST /api/sessions/<id>/close`, `POST .../send` `{"text":"z"}`, `PATCH /api/sessions/<id>` `{"permissionMode":"plan"}`.
- Expected: 409 "This project is archived. Unarchive it to continue." (C-SES-11; sessions.md rule 22: no Start, Send, Stop, switch for an archived project's sessions). The five message routes do answer 409 (AC 10).
- Actual: `/send` answers `{"ok":true}` at 200 both while the runtime is open (message queued) and after close (runtime reopens, "z" is delivered and Claude replies, visible in `/history`); PATCH answers 200 and saves. `manager.send`/`open` have no archived check; only `refusalFor` (used by the paused-message routes) has one. Archiving also leaves the open app session running.
- Evidence: curl output in the T15.07 QA session; `test-results/qa/T15.07/` in the T15.07 worktree.
- Suggested severity: minor now (the composer is disabled in the UI by E16 and AC 10 names only the five message routes), but a server-side backstop for send/interrupt/patch/open is worth a ticket before T16 ships.
- Triage (2026-11-25, tech-lead): ticket **T15.13** (E15, S): one archived check on send, interrupt, reopen, PATCH, prompt answers and the terminal `open` (409 / 4001 with C-SES-11), as T16.13 did for DELETE (BUG-113).

### BUG-094 · The packaged tray folder carries the README, and every build warns about the missing description and author
- Found on: T14.07 (code review notes CR14.07-02 and CR14.07-04).
- Steps: `npm run dist:win` in `command-center/`; list `release/win-unpacked/resources/tray/`.
- Expected: only the 8 tray images in `resources/tray/`; a build without warnings.
- Actual: `README.md` ships too (`extraResources` takes the whole folder); electron-builder warns "description is missed in the package.json" and "author is missed" on each build.
- Evidence: QA round 1 listing of `release/win-unpacked/resources/tray/` (9 entries) and the dist:win log.
- Suggested severity: minor (harmless; add `filter: ['!README.md']` and `description`/`author` to package.json).
- Triage (2026-11-25, tech-lead): merged into **T19.04** (v2 cleanup): tray `README.md` filtered out of `extraResources`, `description` and `author` in package.json (AC 4a).

### BUG-095 · In the app, notifications are already allowed on first launch, so Settings never offers Turn on notifications
- Found on: T14.05 (QA round 1), commit 93d5680; the cause is probably in E14 (T14.03 window and session setup), not in T14.05.
- Steps: launch the built app on a fresh data folder (`npm run app` with a temp `CC_DATA`, or the e2e-app launcher), open Settings, and in the page run `Notification.permission`.
- Expected: `default` at first, with the Windows notifications row offering Turn on notifications (R-CL-25, TR-002: the permission is asked only from that click).
- Actual: `granted` from the first launch; the row has no Turn on notifications button, and a question event would show an OS notification without Juan opting in. The ticket's QA step 4 ("Settings → Turn on notifications") cannot be done as written for that reason.
- Evidence: C:\Users\Juan Ramirez\Documents\dashboards-wt\T14.05\command-center\test-results\qa\T14.05\4a-settings-light.png (Settings); the `NOTIF_PERM_INIT granted` and `TURNON_VISIBLE false` lines of the scratch run (C:\Users\Juan Ramirez\Documents\dashboards-wt\T14.05\command-center\test-results\qa\T14.05\qa.spec.ts).
- Suggested severity: minor (needs a tech-lead call: either Electron's permission handler should answer `default`/prompt until the click, or the row should read as On in the app).
- Triage (2026-11-25, tech-lead): merged into **T18.05**: in the app the Notifications switch's stored value (default Off) gates every notification, renderer and main (T20.10 depends on it); the page permission no longer decides (product `changes-to-v1.md`: plain On / Off, no browser permission step). AC 3b.

### BUG-096 · T14.06's hooks e2e spec: the `median` helper sits between the `runHook` doc comment and `runHook`
- Found on: T14.06 (code review CR14.06-04, confirmed still present at commit c8af356 by QA).
- Steps: open `command-center/tests/e2e-app/hooks.spec.ts`, lines 31 to 38.
- Expected: the `/** Runs command the way Claude does... */` comment sits directly above `runHook`.
- Actual: it sits above `median`, so it describes the wrong function.
- Evidence: the file at commit c8af356.
- Suggested severity: minor (comment only; move `median` above the comment).
- Triage (2026-11-25, tech-lead): merged into **T19.05** (test-only; move `median` above the `runHook` comment).

### BUG-097 · T15.08: a task whose app session Juan stopped (or Undo restored) shows "Stopped by you" only in the drawer History row
- Found on: T15.08 (QA round 1, commit a08ebc8).
- Steps: 1. `npm run dev:fixtures -- --port 5286 --store default`. 2. `POST /api/sessions` {owner:{kind:'task',taskId:'t-login-copy'}, prompt:'Fix the copy #scenario:slow'} (Origin header). 3. Open http://127.0.0.1:5286/projects/p-playground, open Fix login copy, Delete task, then Undo in the toast. 4. Look at the card in Waiting for you, then open it.
- Expected: the task reads as Stopped by you (the v1 banner "Stopped by you. The conversation is kept." exists for background runs in `TaskStart.tsx` lines 119 to 128).
- Actual: the card shows only "Claude" and Respond; the drawer has no stopped banner (the banner only runs for `session.kind === 'background'`); "Stopped by you" appears only as a History row, and the Session block says "Runs in: The background", "Model: Not known yet" for an app session.
- Evidence: C:\Users\Juan Ramirez\Documents\dashboards-wt\T15.08\command-center\test-results\qa\T15.08\undo-restored-light.png, undo-restored-drawer-light.png.
- Suggested severity: minor (probably folded into T16.x when the session view replaces the drawer's run strip; tech lead to decide).
- Status: open
- Triage (2026-11-25, tech-lead): ticket **T18.06** (with BUG-085). The drawer's stopped banner now covers app sessions (T16.04, T20.02, T20.03), kept as a regression AC; the Session block's "Runs in The background" and "Model Not known yet" are fixed there.

### BUG-098 · T16.02: a markdown heading in Claude's reply is a second `h1` on the session page
- Found on: T16.02 (QA round 1), commit 01fea9e.
- Steps: 1. `npm run dev:fixtures -- --port 5286 --store default`. 2. Create an idle session (`POST /api/sessions` {owner:{kind:'project',projectId:'p-playground'},title:'Markdown check'}) and put a transcript line whose Claude text starts with `# Heading one` in the fixture Claude home. 3. Open `/sessions/<id>` and run `document.querySelectorAll('h1')`.
- Expected: one `h1` per page (the session title); Claude's headings sit lower in the outline or are styled headings without changing the page outline.
- Actual: two `h1` (`Markdown check` and `Heading one`); `getByRole('heading', {level:1})` is ambiguous (a Playwright strict-mode error), and a screen-reader heading list shows Claude's text as a page title.
- Evidence: C:\Users\Juan Ramirez\Documents\dashboards-wt\T16.02\command-center\test-results\qa\T16.02\md-dark.png.
- Suggested severity: minor (map `#` to `h2` or lower in the react-markdown components).
- Status: merged into T16.02 round 3 (headings one level down, capped at h6; AC 10m) · tech-lead 2026-11-22

### BUG-099 · T16.02: after a reload, a turn Juan stopped reads as "You said: [Request interrupted by user]"
- Found on: T16.02 (QA round 1), commit 01fea9e.
- Steps: 1. Create a session with prompt `#scenario:slow` (fixture server, Origin header). 2. Open `/sessions/<id>`, press Stop (the page shows "Stopped by you. Send a message to continue."). 3. Reload the page.
- Expected: the history shows the stopped turn as the stopped row (or hides Claude's own marker line).
- Actual: the log ends with a right-aligned "You · 17:15 said: [Request interrupted by user]" bubble, as if Juan had typed it; the stopped row is gone. Real Claude transcripts write the same marker line, so this will show in daily use; also the interrupted tool shows as a red "2 steps, 1 failed" group.
- Evidence: observed in the browser on session 5e8e236f-… (no screenshot saved; the text came from `document.querySelector('[role=log]').innerText` after reload).
- Suggested severity: minor (map the marker in the history reader, T15.07, or in `ChatItems`).
- Status: merged into T16.19 (interrupt marker read back as the stopped row; AC 6) · tech-lead 2026-11-22

### BUG-100 · T16.02: after Stop on a task's app session the task still reads "Claude is working ... in the background"
- Found on: T16.02 (QA round 1), commit 01fea9e; same family as BUG-097; AC 4's clause "the task shows Stopped by you (T15.06)" cannot hold because T15.06 says "An interrupted turn changes no lane (Stop is T18.01)".
- Steps: 1. `POST /api/sessions` {owner:{kind:'task',taskId:'t-onboarding'}, prompt:'task run #scenario:slow'}. 2. Open `/sessions/<id>`, press Stop (POST /interrupt 200, live state none). 3. Open `/projects/p-playground?task=t-onboarding`.
- Expected: the task shows Stopped by you (or at least no longer "working").
- Actual: the task stays In progress with its Claude tag; the drawer banner says "Claude is working, started just now in the background" with an "Open a copy in Claude" button; the task record has no `session.stopped` and no History row.
- Evidence: C:\Users\Juan Ramirez\Documents\dashboards-wt\T16.02\command-center\test-results\qa\T16.02\4-task-stopped-board-light.png.
- Suggested severity: minor (T18.01 owns Stop's effect on tasks; the tech lead should drop the clause from T16.02's AC 4 or fold this into T18.01).
- Status: merged into T18.01 (Stop's task effect is server-side from any surface, AC 4a); clause removed from T16.02 AC 4 · tech-lead 2026-11-22

### BUG-101 · T16.18: every change event re-runs every board card's layout effect (all Move grips get title and aria-describedby rewritten), even a session change the board does not read
- Found on: T16.18 (QA round 1), commit 8abc0ca. Not a regression of T16.18: the v2 base (7c8c9065) does the same, so this is an R-Q-4 gap that already existed.
- Steps: 1. Open `/projects/p-playground` on fixtures. 2. In the console attach a `MutationObserver` on `document.body` (attributes, subtree), then `fetch('/api/sessions/s-acme-1', {method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({title:'x'})})`. 3. Read the records after 2 s.
- Expected: no board mutation (no card reads that session; the baseline without a change is 0 mutations in 4 s).
- Actual: 22 attribute mutations, `title` and `aria-describedby` on each of the 11 `Move ...` grip buttons (`DragBoard.tsx` `useLayoutEffect` without dependencies re-runs when `DragBoardItem` re-renders, so the cards re-render on any `changes` event). No visible flicker; the values written are identical.
- Evidence: observed values above (same 22 on v2 base and on ticket/T16.18); no screenshot (no visual change).
- Suggested severity: minor (render cost only; give the effect dependencies or memoise the items if R-Q-4 is to hold for the board).
- Triage (2026-11-23, tech-lead): ticket **T16.20** (no-op attribute writes in `SortableCard`'s layout effect, and stop the board re-render where a cache selector changes identity on a session-only change); size S, parallel. Kept as a ticket because v2 sends session changes on every turn.

### BUG-102 · T20.02: an archived project's stopped session shows two stopped rows, the first saying "Stopped by you."
- Found on: T20.02 (QA round 1), commit 683aed1.
- Steps: 1. Real app or fixture server: start a project session on Playground with `#scenario:slow`. 2. Archive the project (Archive project, confirm). 3. Open `/sessions/<id>`.
- Expected: one row, "Stopped when the project was archived. Send a message to continue." (C-CHAT-11).
- Actual: the last two log rows are "Stopped by you. Send a message to continue." and then the C-CHAT-11 row; the first is wrong (Juan did not press Stop). Not shown after a helper restart.
- Evidence: C:\Users\Juan Ramirez\Documents\dashboards-wt\T20.02\command-center\test-results\qa\T20.02\S3-archive-session-light.png and qa-notes.log in that folder ("S3 archived page last row").
- Suggested severity: minor (the interrupted result item is read as "Stopped by you"; skip it when the record's `stopped.by` is archive or delete).
- Triage (2026-11-25, tech-lead): merged into **T20.11** (one stopped row when the app stopped the session; AC 2 names this project-session case).

### BUG-103 · T20.02: at 360 px the session page shows a horizontal scrollbar above the composer
- Found on: T20.02 (QA round 1), commit 683aed1 (probably older than this ticket; seen on a stopped project session with a "1 step" row).
- Steps: 1. Open a stopped session page in a 360 px wide window. 2. Look above the composer.
- Expected: no horizontal scrollbar; the log fits.
- Actual: a full-width horizontal scrollbar track with a thumb sits between the log and the composer (document scrollWidth is 360, so an inner scroller overflows).
- Evidence: C:\Users\Juan Ramirez\Documents\dashboards-wt\T20.02\command-center\test-results\qa\T20.02\S1-session-project-light-360.png.
- Suggested severity: minor (T16.02 area; find the inner element wider than the log).
- Triage (2026-11-25, tech-lead): ticket **T16.26** (E16, S): find the element wider than the log at 360 px; long words wrap, code keeps its own sideways scroll.

### BUG-104 · T16.05: a first message whose reply finishes before the session page loads shows the whole turn twice
- Found on: T16.05 (QA round 1), commit 5dcca56. The session page code is not changed by T16.05 (`git diff v2...HEAD` has no `SessionPage` or conversation file): New session is the first flow that opens `/sessions/:id` in the same moment as the create reply.
- Steps: 1. Fixture server (`npm run dev:fixtures -- --port 5286 --store default`). 2. Open `/projects/p-playground/sessions`, press New session, type `Dup check #scenario:reply`, press Enter. (Same with `#scenario:tools`.) 3. Read the log on the session page that opens.
- Expected: "You" message, Claude reply, one "Worked for" line, once.
- Actual: the "You" message and Claude's reply (and the "3 steps" row for `tools`) appear twice, under "Earlier in this conversation" and again below it; it stays until a reload (after reload: once). `#scenario:long` (10 s) is fine, a `#scenario:permission` turn is fine, and a hard load of `/sessions/<id>` after a quick create is fine. Same duplicate with no New session page at all: `fetch('/api/sessions', {method:'POST', body:{owner:{kind:'project',projectId:'p-playground'}, prompt:'x #scenario:reply'}})` then immediately `history.pushState` to `/sessions/<id>` plus a `popstate` event (twice 2 of 2), but not when the navigation waits 300 ms.
- Evidence: C:\Users\Juan Ramirez\Documents\dashboards-wt\T16.05\command-center\test-results\qa\T16.05\dup-reply-final.png and 03c-sent-light.png (history fetch and live events both carry the finished turn; probably only a reply faster than the page's history load, so likely rare with real Claude, which takes seconds).
- Suggested severity: medium (wrong-looking conversation in the main New session flow whenever the reply is quick; dedupe the history items against the live log by id/turn when the page mounts after the turn ends).
- Triage (2026-11-24, tech-lead): ticket **T16.21** (E16). Each turn gets one source, as in T16.19: stream items carry their turn's start time, `GET /history` answers `endedTurns` (the last ended turn's start, read before the transcript), and the page drops stream items of turns the history already holds. Not a T16.05 blocker: the code is the session page's merge, untouched by T16.05.

### BUG-105 · T16.05: the Claude sessions tab's accessible name has no comma ("Claude sessions 2 waiting for you")
- Found on: T16.05 (QA round 1), commit 5dcca56 (same as code review CR16.05-01).
- Steps: 1. Open `/projects/p-playground/sessions` with one session waiting (send `Ask #scenario:permission` from New session). 2. Read the tab's link text/accessible name.
- Expected: "Claude sessions, 1 waiting for you" (C-SES-13, AC 6).
- Actual: "Claude sessions 1 waiting for you" (shared `Tabs` Count, same as "Board 10 open tasks"); the e2e asserts the comma-less name.
- Evidence: observed value from the page (Playwright `innerText` of the tab link); no screenshot.
- Suggested severity: minor (screen readers read it clearly; fix the copy line and AC or give `Tabs` a separator).
- Triage (2026-11-24, tech-lead): question for Juan, **TQ-023** (`plan/v2/open-questions.md`); recommendation A: the copy line and T16.05 AC 6 follow the shared `Tabs` Count (no comma, like "Board 10 open tasks"). Pending; T16.05 is not held for it.
- Resolved (2026-11-24, tech-lead): Juan answered TQ-023 = A. The comma-less name is the intended wording; T16.05 AC 6 updated, C-SES-13 to follow via TR-043. No code change.

### BUG-106 · v2: NewSessionPage.test.tsx raises 3 unhandled rejections (`reading 'filter'` at useSessionControls.ts:42), so `npm test` exits 1 although every test passes
- Found on: T20.03 (code review round 2), commit e4daded; the same 3 errors on a clean `v2` checkout (`dashboards-wt/v2-main`), so not from T20.03. Introduced by the T16.05 plus T16.06 merge interaction.
- Steps: 1. `npx vitest run src/features/session/NewSessionPage.test.tsx` in `command-center/`. 2. Read the end of the output.
- Expected: 8 passed, no errors, exit 0.
- Actual: 8 passed, `Errors 3 errors`: "TypeError: Cannot read properties of undefined (reading 'filter') at src/features/session/useSessionControls.ts:42:58"; in the full `npm test` the run ends with exit code 1 and `npm run verify` stops there.
- Root cause (guess): T16.06 added `fetchModels(sessionId)` to `useSessionControls`; T16.05's test stubs `fetch` with no `/models` branch, so the request falls through to the default `{ store, rev }` answer, which is `ok` but has no `models`, and `answer.models.filter(...)` throws inside the promise. Fix: add a `url.endsWith('/models')` branch returning `{ models: [] }` to the fetch stub; optionally make the hook tolerate a missing `models` (`answer.models ?? []`).
- Suggested severity: medium (red verify for every ticket until fixed; no user-visible effect).
- Fix (2026-11-24, senior-engineer): added the `/models` branch returning `{ models: [] }` to the fetch stub in `NewSessionPage.test.tsx`; branch `bug/BUG-106` in `dashboards-wt/BUG-106`, commit f087f26. `npm test` shows no unhandled errors (247 files passed, 2722 tests). The hook is unchanged: `fetchModels` is typed to return `models`, so a malformed reply is a contract break, not something to hide. Status: in code review.

### BUG-107 · T20.03: the window's console logs `net::ERR_INCOMPLETE_CHUNKED_ENCODING` each time the helper it was connected to stops
- Found on: T20.03 (QA round 1), commit 53b33b7.
- Steps: 1. Start the app on fixture data (`CC_HOST_PIPE` set). 2. Open `/settings`. 3. Press Stop background helper (with or without sessions working). 4. Read the window's console (`page.on('console')`).
- Expected: no console error; a helper that exits on purpose is not an error.
- Actual: one `error: Failed to load resource: net::ERR_INCOMPLETE_CHUNKED_ENCODING` per stop (the open event stream of the old helper is cut), and one more for the banner restart path; nothing visible in the UI.
- Evidence: `C:\Users\Juan Ramirez\Documents\dashboards-wt\T20.03\command-center\test-results\qa\T20.03\qa-notes.log` (last line "console").
- Suggested severity: minor (inherent to ending a server with an open stream; the window recovers; could be avoided by closing the stream from the page before `helper.restart()`).
- Triage (2026-11-24, tech-lead): **won't fix** for now. A console line only, no user effect, and the stream is cut by the helper exiting on purpose; closing the page's stream first would add a renderer step to every stop path (Settings, banner, T20.06's Quit and stop Claude) for nothing Juan sees. Specs that assert a clean console after a stop or restart ignore `ERR_INCOMPLETE_CHUNKED_ENCODING`. Reopen if it hides a real error in support logs.

### BUG-108 · T20.03: a working session stopped by Stop background helper shows "Stopped by you." and then "Stopped when the background helper was stopped." on its page
- Found on: T20.03 (QA round 1), commit 53b33b7.
- Steps: 1. Start the app on fixture data with the fake SDK. 2. Start a project session with `Go #scenario:slow` (it works). 3. Settings → Machine → Stop background helper → Stop helper. 4. Open the session page (`/sessions/<id>`).
- Expected: one stopped row, C-CHAT-9 (the stop was not Juan's action on the session).
- Actual: two rows: "Stopped by you. Send a message to continue." (from the transcript's `[Request interrupted by user]` line, because `stopAll` closes each runtime as `'user'`) and then C-CHAT-9. The last row is C-CHAT-9, so T20.03 AC 1a holds.
- Evidence: `C:\Users\Juan Ramirez\Documents\dashboards-wt\T20.03\command-center\test-results\qa\T20.03\session-stopped-light.png` and `session-stopped-dark.png`.
- Suggested severity: minor (copy says Juan stopped it; tech lead to decide whether the interrupt marker should be hidden when `stopped.by` is `helper-stop`).
- Triage (2026-11-24, tech-lead): ticket **T20.11** (E20). When the record carries `stopped` (any app reason: helper stop or restart, archive, delete), the latest history page drops the trailing interrupt marker of that turn, and the manager's app-initiated closes emit no live "Stopped by you"; Juan's own Stop is unchanged.

### BUG-109 · T20.02: crash.spec.ts:126 ("project and general sessions say C-CHAT-10") flakes: page.goto interrupted while the window navigates to the new helper origin
- Found on: T20.03 (code review round 3); the engineer also saw it on T17.01 and T20.03 runs, independent of those changes.
- Steps: 1. `npm run e2e:app` (or only `tests/e2e-app/crash.spec.ts:126`) on a loaded machine. 2. The test restarts the helper, then calls `page.goto` while the app window is still navigating to the new helper origin (new port).
- Expected: the test passes every run.
- Actual: sometimes `page.goto` fails as interrupted by the window's own navigation. It passed in my round 3 run (22 of 22).
- Suggested test fix: after the restart, wait for the window to land on the new origin (for example `await app.page.waitForURL(url => url.port === String(fresh.port))`, using the new helper port) before calling `page.goto`, or navigate to the new origin the window already shows instead of a stale one. Test-only; no product change.
- Suggested severity: minor (flaky test).
- Triage (2026-11-24, tech-lead): ticket **T20.12** (E20, test-only, S): wait for the window to land on the new helper origin before `page.goto`, in every e2e-app spec with the pattern; no timeouts or retries raised.

### BUG-110 · T16.03: a question's Other answer made of zero-width characters enables Send answers and the server refuses it
- Found on: T16.03 (QA round 1), commit 6796215.
- Steps: 1. `npm run dev:fixtures -- --port 5286 --store default`, open `/sessions/s-play-1`. 2. Send `q #scenario:question`. 3. Choose Other on the first question, type two zero-width spaces (U+200B), answer the rest.
- Expected: Send answers stays disabled (T15.12 refuses invisible-only answers).
- Actual: Send answers is enabled; clicking it gets a 400 (one console error) and the card shows "Answer every question to send."
- Evidence: `C:\Users\Juan Ramirez\Documents\dashboards-wt\T16.03\command-center\test-results\qa\T16.03\g1.out`.
- Suggested severity: minor.
- Triage (2026-11-25, tech-lead): ticket **T16.24** (E16, S) with BUG-091: the card's Other counts only with visible text, by the same `hasVisibleText` the server uses.

### BUG-111 · T16.03: a docked card leaves the log 32 px tall, and at 360 px the page scrolls
- Found on: T16.03 (QA round 1), commit 6796215.
- Steps: 1. Fixture server as above, `/sessions/s-play-1`. 2. Window 1280x700, send `#scenario:question`: log is 32 px high. 3. Window 360x700, send `#scenario:permission`: log 32 px, composer bottom at 701 px, page scrollHeight 846.
- Expected: a usable strip of the log above the dock; no page scroll at 360x700 as without a card (baseline scrollHeight 700).
- Actual: as above; also the "New messages" pill overlaps the Waiting chip at 360.
- Evidence: `C:\Users\Juan Ramirez\Documents\dashboards-wt\T16.03\command-center\test-results\qa\T16.03\b1.out`, `s9-q4-360-light.png`, `s8-q4-700-light.png`.
- Suggested severity: minor.
- Triage (2026-11-25, tech-lead): merged into **T16.22** (now M) and added to **TR-044** as item 2 for the ux-designer (not sent): assumed rule, the log keeps a 6rem strip, the dock shrinks first (footer pinned), no page scroll at 360 × 700, the New messages pill clear of the Waiting chip (AC 7 to AC 10).

### BUG-112 · T17.02: the exited line adds "(code N)" that C-TERM-2 does not have
- Found on: T17.02 (QA round 1), commit 2b31ad2.
- Steps: 1. Launch the app on fixture data, open a session saved with `view: terminal`. 2. Focus the terminal, type `/exit`, Enter.
- Expected: C-TERM-2 "Claude Code exited. Start again continues this conversation." with Start again.
- Actual: "Claude Code exited (code 0). Start again continues this conversation." (the exit code comes from `TerminalPane` in `src/ds/organisms/TerminalPane.tsx`).
- Evidence: `C:\Users\Juan Ramirez\Documents\dashboards-wt\T17.02\command-center\test-results\qa\T17.02\exited-1440-light.png`.
- Suggested severity: minor (copy; ask product whether the code stays).
- Status (2026-11-24, code review round 2): fixed on ticket/T17.02 at d7ee57a: `TerminalView` no longer passes `exitCode`, so the pane reads C-TERM-2 verbatim; component and app assertions updated. QA re-checks.

### BUG-113 · T16.13: the server deletes a session of an archived project when asked directly
- Found on: T16.13 (QA round 1), commit bb14aec.
- Steps: 1. `npm run dev:fixtures`, create a session in "Dashboards" with `POST /api/sessions`, archive the project with `project.archive`. 2. `DELETE /api/sessions/<id>` (same origin header).
- Expected: refused, as archived projects are read-only (sessions.md rule 22); the header already hides Delete session and the pen for it.
- Actual: 200 with a pending delete; only the UI hides it. Not reachable from the app.
- Evidence: C:/Users/Juan Ramirez/Documents/dashboards-wt/T16.13/command-center/test-results/qa/T16.13/arch.mjs (output "DELETE api ... 200"), C:/Users/Juan Ramirez/Documents/dashboards-wt/T16.13/command-center/test-results/qa/T16.13/06-archived-light.png.
- Suggested severity: minor (defence in depth; API only).
- Status (2026-11-25): fixed on ticket/T16.13 at e58cc09: `DELETE /api/sessions/:id` answers 409 "This project is archived. Unarchive it to delete its sessions." for a session of an archived project and stops nothing; route test "T16.13 BUG-113 delete refuses a session of an archived project".
- Triage (2026-11-25, tech-lead): fixed on ticket/T16.13 (e58cc09), merged into v2 with T16.13 (ce39ad7). Closed.

### BUG-114 · T20.02: crash.spec "a helper that dies 4 times in 60 s" times out waiting for a new helper when the machine is busy
- Found on: T20.12 (QA round 1), commit dbd7267. Also reproduced on the unchanged spec (T20.12's parent, dbd7267~1), so T20.12 did not cause it.
- Steps: in `command-center/`, with other test suites running on the machine (or `npm test` in a loop), run `npm run e2e:app -- tests/e2e-app/crash.spec.ts --repeat-each=10 --workers=1 -g "dies 4 times"`.
- Expected: every run passes.
- Actual: about 1 run in 10 to 20 under load (full file, quiet-ish: 1 of 50; alone: 1 of 10, then 0 of 20; under `npm test` x3: 3 of 10; parent spec alone: 1 of 20) fails with `Error: no new helper within 10000 ms` at `tests/e2e-app/crash.spec.ts:248` (`newHelper(app, pid, 10_000)` inside the 3-restart loop). The test takes about 6 s when it passes, so a helper start that takes over 10 s on a loaded machine is enough.
- Evidence: `C:\Users\Juan Ramirez\Documents\dashboards-wt\T20.12\command-center\test-results\e2e-app\...AC-5-negative--repeat1\error-context.md` (run overwritten by later runs; the error line is in the QA section of the ticket).
- Suggested severity: minor (test-only; fix by waiting on a condition, not a longer timeout, since T20.12 forbids raising timeouts: for example wait for the supervisor's restart log line or the new pid in `host.log`, or find why a restart takes over 10 s under load).
- Triage (2026-11-25, tech-lead): ticket **T20.13** (E20, S, test-only) with BUG-115: the restart loop waits on the supervisor's outcome (new helper or a give-up page) within the test's own timeout, never a raised constant; a give-up fails with its text.
- Re-triage (2026-12-06, tech-lead, Juan's decision): still seen under load after T20.13; re-measured and finished in **T19.06** (after T20.14, BUG-122).

### BUG-115 · e2e-app launch helper: `quit()` hung 120 s because the Electron app did not exit after `electron.close()` under load
- Found on: T20.12 (engineer's evidence, `--workers=2` under `npm test` load), commit dbd7267. Logged by the tech lead from the engineer's and code reviewer's notes; QA did not reproduce it in 150 runs at `--workers=1`.
- Steps: in `command-center/`, `npm run e2e:app -- tests/e2e-app/crash.spec.ts --repeat-each=10 --workers=2` while `npm test` runs in a loop in another shell.
- Expected: every run passes; `quit()` returns once the app has exited.
- Actual: 1 run in 200: "Crash while closed" (T20.02 AC 6) timed out at 120 s inside `first.app.quit()`; the trace's last step is `Close context` after `startSlowSession`. `tests/e2e-app/launch.ts` `quit()` (~lines 63-65) waits for the app process's `exit` with no bound or fallback.
- Evidence: T20.12 ticket, Evidence ("Same with `--workers=2` …") and Code review round 1 ("Open item for the tech lead").
- Suggested severity: minor (test infrastructure; a real app quit hang would also be worth seeing, so the fix must leave a visible trace).
- Triage (2026-11-25, tech-lead): ticket **T20.13** (with BUG-114): `quit()` waits at most `QUIT_WAIT_MS` (20 s), then kills the Electron main process only (never the helper) and adds a `quit-forced` annotation and a warning line, so a real hang stays visible.

## BUG-116 · Quit and stop confirm: buttons are not full width at 360 px
- Found on T20.06 (QA round 2, 2026-12-05). Suggested severity: minor (cosmetic, design system Dialog layout; the engineer notes the Stop and Restart helper confirms look the same).
- Steps: `npm run app`, window at 360 px wide, Settings → Machine → Quit and stop Claude.
- Expected: bottom sheet with full-width buttons (handoff, T20.06 Test plan step 7).
- Actual: bottom sheet shows, but Cancel and Stop and quit keep their natural widths side by side (98 px and 141 px in a 297 px dialog).
- Evidence: `dashboards-wt\T20.06\command-center	est-results\qa\T20.06\step7-confirm-light-360.png`.
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T16.27** (E16, polish) with BUG-123, BUG-124, BUG-130: the narrow Dialog footer rule reaches every confirm's buttons (Quit and stop Claude, Stop and Restart helper).

## BUG-117 · After Stop and switch, the chat history shows "Stopped by you"; a cancelled permission request leaves no C-PERM-14 receipt
- Found on T17.04 (QA round 1, 2026-12-05; code review note CR17.04-01 and CR17.04-02). Suggested severity: minor (wording; product flow says the switch is not shown as "Stopped by you").
- Steps: `npm run app` on the default fixture, open s-play-1, send "Go #scenario:slow", pick Terminal, Stop and switch, then pick Chat.
- Expected: history shows the interrupted step without "Stopped by you" (switch-view.md), and for a pending permission card a "Cancelled when you switched to the terminal. Claude asks again when it continues." receipt (C-PERM-14).
- Actual: "Stopped by you. Send a message to continue." under the step; with a permission card no cancelled receipt at all (the same "Stopped by you" note instead). The task card and Home show nothing wrong.
- Evidence: `dashboards-wt\T17.04\command-center\test-results\qa\T17.04\5-chat-after-stop-switch-light.png`, `dashboards-wt\T17.04\command-center\test-results\qa\T17.04\16-perm-back-in-chat-light.png`.
- Triage (2026-12-06, tech-lead): Juan decided to fix it. Ticket T17.07 (E17), depends on T17.04; CR17.04-02 folded in.

## BUG-118 · Each switch to Terminal leaves a headless conhost.exe under the helper
- Found on T17.04 (QA round 1, 2026-12-05). Suggested severity: minor (Windows only; no second Claude process; cleared when the helper stops; may predate T17.04).
- Steps: launch the app on the default fixture, open a session, switch Chat to Terminal to Chat twice, list the helper's child processes.
- Expected: no child process left once the view is Chat.
- Actual: after each return to Chat one `conhost.exe --headless` stays (1 after one switch, 2 after two); the stub `node` exits.
- Evidence: scratch probe output, 2026-12-05 (descendants listed 1.5 s and 7.5 s after the switch).
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T17.08** (E17, S): the PTY manager releases the pty (closes the pseudoconsole) after every end of a terminal, so no conhost.exe is left.

## BUG-119 · Two tabs sending the first message of a general task's conversation at once make two sessions
- Found on T18.02 (QA round 1, 2026-12-05; same as CR18.02-01). Suggested severity: minor (needs two sends within milliseconds; the drawer still shows one row, the other session is orphaned).
- Steps: on the default fixture open `/sessions/new?for=t-kevin` in two tabs, type a message in each, press Enter in both at the same moment (scratch Playwright: `Promise.all([press, press])`; or 8 concurrent `POST /api/sessions` with `owner: {kind:'task', taskId:'t-kevin'}` and the Origin header).
- Expected: one session; the second send is refused with the 409 "This task already has a Claude conversation."
- Actual: two tabs gave 2 sessions for t-kevin, each tab navigated to its own session; 8 concurrent POSTs gave 8 x 201 and 8 sessions. A sequential second POST correctly gets 409.
- Evidence: scratch output 2026-12-05 (`test-results/qa/T18.02` in the T18.02 worktree). Cause per review: `server/routes/sessions.ts` general-task branch checks `sessionsByOwner` before the awaits and does not re-check inside `data.apply`.
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T18.07** (E18, S) with BUG-120: the one-conversation check is repeated inside the store write; the loser starts nothing and gets 409 with the existing `sessionId`.

## BUG-120 · "Talk to Claude" page for a task that already has a conversation: send fails with a doubled full stop and a Try again that cannot work
- Found on T18.02 (QA round 1, 2026-12-05). Suggested severity: minor (reachable by a stale `/sessions/new?for=<id>` page or tab, or the losing tab of BUG-119).
- Steps: on the default fixture with a conversation for t-steven, open `/sessions/new?for=t-steven`, type a message, press Enter.
- Expected: a short message without a doubled stop, and a way to the existing conversation (or the page redirects to it); no Try again that repeats the same refusal.
- Actual: alert "Couldn't send: This task already has a Claude conversation.." (server text ends with a full stop and the client adds one) with a "Try again" button that gets the same 409 every time; no link to the existing session.
- Evidence: `qa-T1802-explore-409-light.png` (moved to `test-results/qa/T18.02/explore-409-light.png`).
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T18.07** with BUG-119: a stale `/sessions/new?for=` page replaces itself with the existing conversation; a refused send shows one full stop, keeps the text, and offers Open conversation instead of Try again.

## BUG-121 · At 360 px with three queued or paused rows the conversation shrinks to a 32 px strip and its last line paints over the composer
- Found on T16.16 (QA round 1, 2026-12-06). Suggested severity: minor (needs a 360 x 800 window and three rows; the page scrolls, nothing is lost; the same happens with three Queued rows, so it predates T16.16).
- Steps: default fixture, 360 x 800 viewport, new session in Playground; send "Go slowly #scenario:slow", queue "one", "two", "three", press Stop (or leave them Queued).
- Expected: the conversation keeps a usable height (the page scrolls, or the composer's rows scroll), and nothing paints over the composer.
- Actual: `[role=log]` clientHeight 32 px (scrollHeight 200); the "You · 23:40" line of the last message shows at the top right of the composer, over the first row. Page scrollHeight 895 (paused) / 806 (queued) at 800 px.
- Evidence: `test-results/qa/T16.16/X-three-queued-360.png`, `X-three-paused-360.png`, `I-three-light-360.png` in the T16.16 worktree.
- Triage (2026-12-06, tech-lead): fixed by **T16.22** (log floor `--session-log-min`; e2e at 360 x 800 with three queued rows), merged into v2. Closed.

## BUG-122 · Under load a restarted helper exits with code 1 and the supervisor gives up (start-failed) before the 4th death
- Found on T20.13 (engineer's evidence, 3 of 75 runs; QA round 1, 2026-12-06: 5 of 10 "dies 4 times" runs failed this way under heavy machine load, 1 of 10 at `--workers=2`, 0 of 10 alone). Suggested severity: minor for the test suite; possibly real for Juan if a restart after a crash can fail the same way (needs a tech-lead look: product code in `electron/helper.ts` or `host/`).
- Steps: in `command-center/`, `npm run e2e:app -- tests/e2e-app/crash.spec.ts -g "dies 4 times" --repeat-each=10 --workers=1` while `npm test` loops in another shell (and other suites run).
- Expected: each restart after `process.kill(helperPid)` brings a new helper; the 4th death in 60 s shows "The background helper keeps stopping".
- Actual: the restarted helper sometimes exits with code 1; the supervisor reports start-failed and the window shows "Command Center couldn't start its background helper - it exited with code 1. Details are in ...\logs\host.log." On the 3rd or 4th restart. In the 4th-death case the test fails on `getByRole('heading', { name: 'The background helper keeps stopping' })` because the title is "couldn't start" instead. `host.log` shows no error line for the helper that exited 1. Suspect: the restart 500 ms after the death meets a resource of the killed helper that is not yet free (pipe or port).
- Evidence: T20.13 ticket (Evidence and QA round 1); test-results `crash-T20-02-a-helper-that-d5dc7-the-log-path-AC-5-negative-*` in the T20.13 worktree (error-context.md, trace.zip).
- Triage (tech lead, 2026-12-06): ticket **T20.14** (E20, agent, S). Root cause, high confidence: the test kills the new helper before the app has adopted it. `restarted()` returns when the test's own hello poll (50 ms) sees the new pid; the app's `launch()` polls every 100 ms and races the child's exit, so a helper killed in that gap is reported as `start-failed` ("exited with code 1": `process.kill` on Windows is TerminateProcess with code 1, which writes no log line). Load widens the gap. Pipe or port reuse ruled out (those paths exit 0 or log). Real-world risk for Juan very low (a crash within ~100 ms of a restarted helper's first hello; he would see "couldn't start" with Try again, nothing lost). T20.14 makes the test wait for the window on the new helper's origin before killing, and makes main write a host.log line whenever a helper fails to start (the page points there and had nothing). No product rule changes.

## BUG-123 · T18.03: a migrated waiting conversation shows "Idle" in its header while its card says Waiting for you
- Found on T18.03 (QA round 1, 2026-12-06). Suggested severity: minor (shown only until Juan answers; the question itself is in the conversation and on the card).
- Steps: load a v1 store where a task is Waiting with a desktop link (`t-waiting`, `fx-asked`), open /projects/p-playground, click Respond on "Pick a date library".
- Expected: the session page tells Juan Claude is waiting for his answer (or at least not "Idle"), like the board card.
- Actual: the header chip reads "Idle" (the page takes its state from a live process, and a migrated record has none), while the card and the Home list say "Waiting for you". The long question is the last Claude message.
- Evidence: `test-results/qa/T18.03/04-respond-chat-light.png` in the T18.03 worktree.
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T16.27** (polish): with no live process the header uses the record's state, so a migrated waiting conversation says "Waiting for you".

## BUG-124 · T18.03: the design gallery still shows the desktop launch states ("Launching in the desktop app", "Still waiting for the desktop app")
- Found on T18.03 (QA round 1, 2026-12-06). Suggested severity: trivial (gallery only; code review CR18.03-02 noted the same for MoleculesGallery's "Claude desktop" option).
- Steps: `/__ds` card molecules, the "Launch pending" states, in `src/ds/gallery/CardMoleculesGallery.tsx` lines 62 to 69.
- Expected: no desktop wording once the hand-off is retired (T18.05 wording pass).
- Actual: both sample cards still show desktop-app text and a retry action.
- Evidence: `git grep -n -i desktop -- command-center/src/ds/gallery` on branch ticket/T18.03.
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T16.27** (polish): the desktop launch states and the "Claude desktop" option leave the galleries.

## BUG-125 · T17.02 e2e-app "a web address in the output opens in the default browser" fails when other Electron or Playwright suites run on the same machine
- Found on T18.03 (QA round 1, 2026-12-06): failed in the full `npm run e2e:app` and again alone right after it (60 s poll for xterm's link cursor never became 1), while a T16.17 and a T20.04 suite were running; then passed 5 of 5 (alone, and `--repeat-each=4`), and passes on the base v2 tip. Suggested severity: minor (test flake; same family as BUG-114 and BUG-122). Not caused by T18.03.
- Steps: `npm run e2e:app -- tests/e2e-app/terminal.spec.ts -g "web address"` while other agents run browser or Electron suites.
- Expected: passes; Actual: `expect(received).toBe(expected)` Expected 1, Received 0 at terminal.spec.ts:305. The test uses the real mouse (`page.mouse.move`), which another suite's window can disturb.
- Evidence: `test-results/qa/T18.03/e2eapp.log` in the T18.03 worktree.
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T19.06** (E19, M, test-only) with the T17.02 clipboard copy/paste flake and BUG-114: diagnose under load, then wait on the terminal's state; no product change, no raised timeouts.

## BUG-126 · The conversation log scrolls sideways by 2 px at 360 px when a "Steps" row is shown
- Found on T18.03 (QA round 1, 2026-12-06). Suggested severity: cosmetic (older than this ticket; the session page and Steps row are untouched by it).
- Steps: any migrated or normal conversation with a Steps row, e.g. `/sessions/s-t-waiting` on the default fixture, viewport 360 x 800, dark or light.
- Expected: no horizontal scrollbar in the conversation.
- Actual: `[role=log]` scrollWidth 315 > clientWidth 313 and a horizontal scrollbar shows under the messages; `.cc-slog__inner` and the `.cc-act` row end at x 329 / 325 beyond the log's right edge.
- Evidence: `test-results/qa/T18.03/04-respond-chat-dark-360.png`.
- Triage (2026-12-06, tech-lead): fixed by **T16.26** (same cause as BUG-103: `.cc-act__head` right margin), merged into v2. Closed.

### BUG-127 · The sidebar footer (Settings and the status lines, now with the helper line) sits below the fold on tall pages
- Found on: T20.07 (QA round 1), commit b897244. T20.07 does not change the layout.
- Steps: open http://127.0.0.1:5291/ at 1280x800 (empty store); look at the bottom of the sidebar without scrolling.
- Expected: Settings and the connection and helper lines stay in view (sidebar as tall as the viewport).
- Actual: the sidebar is as tall as the page (nav height 1166 px, not sticky), so Settings, "Claude CLI connected" and "Background helper: n working" are only visible after scrolling the whole page; none show in 05-two-working-dark.png at 1280x800.
- Evidence: dashboards-wt\T20.07\command-center\test-results\qa\T20.07\02-two-working-light.png and 05-two-working-dark.png.
- Suggested severity: minor (reachable by scrolling, but a live status off-screen on Home loses its point). Ask the designer whether the sidebar should stick.
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T20.15** (E20, S), **blocked** until the ux-designer rules on the sticky sidebar (TR-047, `plan/v2/requests.md`, not sent: designer not reachable). Proposed: sticky full-height sidebar, nav scrolls inside, footer pinned (Orca's way).

### BUG-128 · A keyboard drag cannot move the first card of a lane down when its neighbour is a long, truncated card (the drop stays at position 1)
- Found on: T16.25 (QA round 1), commit 4bbaf67. Not caused by T16.25: reproduced on its parent 93f2e54 (same behaviour, plus the Move menu opening, which T16.25 fixes).
- Steps: `npm run dev:fixtures -- --port 5286 --store default`, 1800 x 900. On /projects/p-playground use each card's Move menu to send "Reconcile the quarterly onboarding checklist..." then "Write onboarding checklist" to In progress, and "Fix login copy" and "Renew the staging certificate" to Waiting for you (Pending is empty; In progress is Write, Reconcile, Wire calendar refresh). Focus the grip of "Write onboarding checklist" (the first grip), press Space, ArrowDown, ArrowDown, Space.
- Expected: the card moves down one position per ArrowDown (as "Reconcile..." does: Space, ArrowDown moved it to position 3 of 3).
- Actual: the announcement stays "Picked up Write onboarding checklist. Position 1 of 3 in In progress." and the drop says "position 1 of 3"; the order does not change. Seen on the first card of a lane when the next card is the long truncated "Reconcile..." card; on a fresh store the first Pending card moves down as expected.
- Evidence: scratch traces, no screenshot (live-region text above). Suggested severity: minor (keyboard drag only; the Move menu's Move down still works). Possibly dnd-kit's keyboard coordinates picking a target by distance; the designer or engineer should check.
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T16.28** (E16, S, `@drag` tests): ArrowDown steps to the next item's slot, not a fixed distance; drag must not regress.

### BUG-129 · The "couldn't start" helper page has no navigation guard: a page script (or a dropped link) can send the whole window to another origin
- Found on: T20.05 (QA round 1), commit 85a7caa; known as CR20.05-03 in the code review.
- Steps: launch the built app with `CC_HOST_FAIL_START=1` and a `fail-start` file in the data folder (the "couldn't start" page shows); in the window run `location.href = 'http://127.0.0.1:<port of any local web page>/'`.
- Expected: the window stays on the startup page (as it does on the helper's origin, where `keepOnOrigin` sends other links to the browser).
- Actual: the window navigates to that page (`page.url()` becomes `http://127.0.0.1:50160/`, which gets the preload's `window.cc` object but no `startup`); a reload after the page is gone shows `chrome-error://chromewebdata/`, with no Try again. Going back returns to the startup page. The IPC sender check still refuses every `cc:startup-*` call from other pages, so it is not exploitable. A real file or link dropped on the window was not tried (Playwright cannot drop onto the native window); it would take the same path.
- Evidence: `dashboards-wt\T20.05\command-center\test-results\qa\T20.05\qa.log` ("navigate-away" and "after reload" lines).
- Suggested severity: minor (needs a page script or a drop; the fix is to register the guard for the file page in `electron/main.ts`).
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T20.16** (E20, S): the startup pages allow renderer navigation only to the startup file; web links go to the browser.

### BUG-130 · A disabled Choice (checkbox or radio row) shows the pointer cursor, not "not-allowed"
- Found on: T16.22 (QA round 1), commit 57b7948; follows CR16.22-01 (the `.cc-choice__input` now covers its row).
- Steps: open `/projects/<id>/context` (the "Let Claude run commands without asking" row, disabled when the project cannot save, or any `Choice` with `disabled`); hover the row. In the page, `getComputedStyle(document.elementFromPoint(rowCentre))` on a disabled row.
- Expected: `cursor: not-allowed` over the whole row (`.cc-choice--disabled`).
- Actual: the input now covers the row and carries `cursor: pointer`, so the element under the pointer reports `pointer` (the label itself still says `not-allowed`). Enabled rows are fine: hover colours, one toggle per click, focus ring and the Space key all work.
- Evidence: observed values on a Choice with `disabled` and `cc-choice--disabled` applied: hit element `cc-choice__input`, cursor `pointer`, label cursor `not-allowed`. Fix: `.cc-choice__input:disabled { cursor: not-allowed }`.
- Suggested severity: minor (cosmetic).
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T16.27** (polish): `.cc-choice__input:disabled { cursor: not-allowed }`.

### BUG-131 · Clicking a macOS notification for a task that has no app session opens a page that does not exist
- Found on: T20.10 (QA round 1), commit 3b0b737; known as CR20.10-01 in the code review. Seen in the code only (no Mac).
- Steps: a task run through the v1 CLI (no app session) asks or finishes while the macOS app has no window; click the notification.
- Expected: the window opens on the task (or just opens).
- Actual: `server/host/attention.ts` falls back to the task id as the session id, so the click opens `/sessions/<taskId>`, which has no page (not-found state).
- Evidence: `server/host/attention.ts` notifyOf; `electron/notify.ts` click target; the code-review note.
- Suggested severity: minor (rare; mark whether the id is a real session and open the task otherwise).
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T20.17** (E20, S) with BUG-132, after T19.02: the payload carries an app `sessionId` or else a `taskId`, and a task click opens its drawer.

### BUG-132 · A clicked macOS notification only opens the window when it shows the helper's notice page
- Found on: T20.10 (QA round 1), commit 3b0b737; known as CR20.10-02 in the code review. Seen in the code only (no Mac).
- Steps: with the helper unreachable (the window shows the "couldn't start" or similar notice page), click a notification.
- Expected: the window opens and, once the helper is back, shows the session.
- Actual: `tell` only reaches the helper's origin, so the `open-session` command is dropped; the window opens on the notice page.
- Evidence: `electron/main.ts` `tell` and `openSession`.
- Suggested severity: minor (a notification needs the helper, so this only happens in a race).
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T20.17** with BUG-131: a click while a notice page shows is kept and applied once the window is on the helper's origin.

### BUG-133 · Switching back to the chat right after a forced switch to the terminal can fail with "This session is already open in the terminal"
- Found on: T17.07 (QA round 1), commit 4e9aa18. Probably older than T17.07 (the terminal start and close in `switch.ts` / T17.04; not re-checked on `v2` without the ticket).
- Steps: with the helper running, a chat session working on `#scenario:slow`; `POST /api/sessions/<id>/view` `{to:'terminal', force:true}`, then at once (no wait) `POST .../view` `{to:'chat'}`. Repeat a few times (it failed on the second round of a loop of 22; it never failed with 1.5 s between the two calls, nor through the UI by clicking Terminal then Chat in quick succession).
- Expected: 200 and the chat view.
- Actual: 500 `Couldn't switch: This session is already open in the terminal`; the session stays in the terminal view.
- Evidence: scratch Playwright spec (deleted), output "D back failed at i=1 ... switchesSoFar=2". Retry after a moment works.
- Suggested severity: minor (needs API speed; a click cannot be that fast).
- Triage (2026-12-06, tech-lead, Juan's decision): ticket **T17.09** (E17, S): switches of one session are serialised (a second waits for the first to settle, never refused).

### BUG-134 · Juan's own Stop within 2 s of a switch shows "Stopped by you" live, and it is gone after a reload
- Found on: T17.07 (QA round 1), commit 4e9aa18; this is CR17.07-02, accepted by the ticket's design.
- Steps: chat working on `#scenario:slow`; Terminal, Stop and switch; Chat at once; send "again #scenario:slow" and press Stop within about 2 s of the switch; the log shows "Stopped by you"; reload.
- Expected: the note stays (Juan pressed that Stop himself).
- Actual: the note is there live, then the history drops the CLI marker because it falls inside `[at - 2 s, until + 2 s]`; after the reload there is no "Stopped by you".
- Evidence: `dashboards-wt\T17.07\command-center\test-results\qa\T17.07\c-own-stop-within-2s-after-reload-light.png`; observed counts live 1, after reload 0.
- Suggested severity: minor (needs a Stop within about 2 s of a switch; narrowing the window to the marker's time after `until` would fix most of it).
- Triage (2026-12-06, tech-lead, Juan's decision): **accepted as the design edge** of T17.07 (CR17.07-02); won't fix. Closed.

## BUG-135 · Unit suite (`npm test`) has many timing-dependent tests that fail when the machine is loaded (CR20.14-02 identified)
- Found on T20.14 (QA round 1, 2026-12-06), while measuring BUG-122 under load.
- Steps: in the T20.14 worktree, start 6 concurrent `npm test` runs (one shell each or background loops) on a machine that is also running an Electron suite.
- Expected: the unit suite passes or at worst fails a test or two rarely, as `npm run verify` did on a quiet machine (3214 passed).
- Actual: each of the 6 runs had 3 to 11 failures. Most frequent: `server/app.test.ts` "T20.02 liveProcesses leaves out a pid that now belongs to an unrelated program" (4 of 6), `server/routes/archiveRuns.test.ts` T07.09 dead stored pids (4), `server/routes/sessions.test.ts` T17.04 (4), `server/claude/hooks/script.test.ts` T12.04 (4), `NewProjectDialog.test.tsx` T05.03, `QuestionCard.test.tsx` T16.08/T16.24, `PromptDock.test.tsx` T16.03, `Combobox.test.tsx` T03.04/T03.15, `server/host/files.test.ts` "fails cleanly when the hold outlasts the budget", `server/store/store.test.ts` 50 ms debounce, `server/store/backups.test.ts`, `tests/fixtures/stub-claude.test.ts`, `fake-sdk.test.ts`, `tests/spike-calendar.test.ts`. None are in `electron/`; the same files re-run alone passed. This is the "one-off unit failure under load" the T20.14 evidence and CR20.14-02 mention.
- Evidence: `dashboards-wt\T20.14\command-center\test-results\qa\T20.14\load-1-1.log` to `load-6-1.log`.
- Suggested severity: minor (test robustness; 5 s default timeouts and fixed sleeps; same class as BUG-114 and BUG-125; fits T19.06 or a new test-hardening ticket).
- Status: open, not triaged (listed for triage 2026-12-07, tech-lead).
- Triage (tech lead, 2026-12-13): new ticket **T19.09** (unit tests that fail under load), batch B19.01 with the e2e flake hunt T19.07.


## BUG-136 · e2e "T16.21 New session with a quick reply shows the turn once" is flaky: "Worked for" does not show within 20 s on some runs
- Found on T18.07 (QA round 1, 2026-12-07); not caused by it: the same flake shows on the `v2` tip (`dashboards-wt\v2-main`, no T18.07 code).
- Steps: `cd command-center && npx playwright test tests/e2e/session-page.spec.ts -g "T16.21 New session with a quick reply"`, repeat 3 to 5 times.
- Expected: both scenarios (`#scenario:reply`, `#scenario:tools`) pass every run.
- Actual: about 1 run in 3, one of the two scenarios fails at `session-page.spec.ts:199` (`getByRole('log').getByText(/^Worked for/)` visible, 20 s timeout) and passes on the next run. T18.07 worktree: 1 failed of 4 runs (plus once in the full file run); v2-main: 1 of 3. The engineer also saw it once under load.
- Evidence: QA of T18.07 (ticket QA section); Playwright traces under `test-results\e2e\session-page-T16-21-...` in each worktree.
- Suggested severity: minor (test robustness; may hide a real race where the end of the first turn of a brand-new session is missed).
- Status: open, not triaged (listed for triage 2026-12-07, tech-lead).
- Triage (tech lead, 2026-12-13): merged into **T19.07** (e2e flake hunt, batch B19.01); if the cause is the product missing the end of a new session's first turn, T19.07 fixes the product with a unit test.

## BUG-137 · Zero-delay bursts of arrow keys during a keyboard drag lose steps and can strand the card
- Found on T16.28 (QA round 1, 2026-12-07); also seen on the parent code (e4c166c9), so not caused by T16.28 (CR16.28-03 predicted it).
- Steps: `npm run dev:fixtures -- --port 5286 --store default`, 1800 x 900, `/projects/p-playground`. Move "Reconcile the quarterly..." then "Write onboarding checklist" to In progress and "Fix login copy" and "Renew the staging certificate" to Waiting for you with their Move menus. Focus the Write grip, Space, wait 600 ms, then send ArrowUp x4 and ArrowDown x4 with no pause between presses (`page.keyboard.press` in a loop), wait 600 ms, press ArrowDown once more.
- Expected: the card ends at position 3 of 3, or at least each press moves it one step.
- Actual: only one of the four ArrowDown presses takes effect (position 2 of 3); in several runs the card stays at position 1 and a further ArrowDown does nothing (announcement stays "position 1 of 3") until ArrowUp is pressed. Presses 30 to 120 ms apart (auto-repeat speed) always worked.
- Evidence: QA of T16.28 (ticket QA section); scratch scripts `seq.cjs` runs described there; screenshots in `dashboards-wt\T16.28\command-center\test-results\qa\T16.28\`.
- Suggested severity: minor (needs presses faster than a person can make; the layout read in the coordinate getter is from the last render).
- Status: open, not triaged (listed for triage 2026-12-07, tech-lead).
- Triage (tech lead, 2026-12-13): **won't fix for v2.** It needs arrow presses with zero delay, faster than a person or keyboard auto-repeat (30 to 120 ms works every time); the board's keyboard drag is unchanged by the restyle (T23.10 keeps our dnd-kit layer). Reopen if it shows at auto-repeat speed.

## BUG-138 · sessions-status.spec T15.06 "a finished turn moves the task to In review" fails once in a full parallel e2e run
- Where: `tests/e2e/sessions-status.spec.ts:42` (line 44: the Pending lane did not show "Write onboarding checklist" within 10 s).
- Found: full `npm run verify` on the v2 tip (6ef612d5), 2026-12-07, machine quiet. Passes alone with `--workers=1` (2.6 s). e2e:app 97 of 97 and vitest 3254 green in the same pass.
- Suggested severity: minor (flake under the parallel run; same family as BUG-136).
- Status: open, not triaged.
- Triage (tech lead, 2026-12-13): merged into **T19.07** (e2e flake hunt, batch B19.01).
