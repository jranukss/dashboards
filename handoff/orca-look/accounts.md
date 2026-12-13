# Claude accounts: design for E21 (answer to TR-049)

Answered 2026-12-13, in Orca's look (Q-077 C), after DQ-022 = A. Unblocks T21.06, T21.07, T21.08, T21.13. Copy: product owner's C-ACC-* (TR-048); where it is not written yet, the strings below marked *(placeholder)* are mine and must be replaced by C-ACC IDs. Orca references are under `src/renderer/src/components/` at 521097c8. Orca has one app-wide account picker and no per-project badge, so the project row, the badges, the "Default" choice and the new-session lines are our deltas; everything else is Orca's pieces.

Rules this design obeys (Juan 2026-12-13, ADR-022): no per-task account; a session keeps its account; signed out blocks a start; general sessions use the default; **nothing account-related is drawn while only System default exists** (tech lead's noise rule, accepted).

## Shared pieces
| Piece | Built from | Notes |
| --- | --- | --- |
| `AccountCard` row | Orca `settings/accounts/account-card.tsx` (name, tags, detail, usage, actions; container queries `@max-[460px]` stack it) | Copy the file; its "Active" tag becomes "Default" (one term for the choice in TR-048 item 1) |
| `AccountCardTag` | `Badge` variants `accountTag`, `accountAttentionTag` (Orca `ui/badge.tsx`) | Text always visible; attention tag text is "Signed out" or "Can't tell", never colour alone |
| `AccountRowMoreMenu` | Orca `account-row-more-menu.tsx` (`DropdownMenu`, trigger named "More actions for ‹label›") | Items: Rename, Remove… (Orca's pause/auto-switch items are not copied) |
| `AccountNameInlineEdit` | Orca `account-name-inline-edit.tsx` | Enter saves, Escape cancels, spinner while saving, error line under the field |
| `AccountLabel` (new) | `CircleUser` icon 12 px + name, `text-xs text-muted-foreground`, `truncate` | Used in board header, session header, lists, new-session page |
| `AccountBadge` (new) | `Badge variant="secondary"` `text-2xs` `max-w-32 truncate` with the name; hidden prefix "Runs on " for screen readers | Task card only, only when the session's account differs from the project's |
| `UsageChip` (new) | `Button variant="ghost-muted" size="xs"` opening a `Popover tone="panel"` | See usage |
| `AccountUsage` | Orca `account-card-usage.tsx` (`AccountCardUsage`, `AccountLimit`), `status-bar/usage/usage-health-tone.ts` | See usage |

## (a) Settings → Accounts (T21.06)
Pane "Accounts" in the Settings section list (`settings.md` §1), content width 784 px.
1. **Pane header row:** title "Accounts" (`text-settings-heading`), right: `Button variant="outline" size="sm"` "Add account" (opens the sign-in dialog) and a ghost icon button `RefreshCw` named "Refresh usage" (one request for all accounts, spinner and `aria-busy` while it runs).
2. **Default choice** (`SearchableSetting`): label "Default for new projects and general sessions"; `Select` listing System default and each account (signed-out ones listed with "(signed out)", selectable, since the default may be signed out and warn); saved on pick, "Saved" status line as every setting; revert and error line on failure.
3. **Rows** in one `Card`, divided by `border-b`: System default first, then accounts in the order added.
   - Name `text-sm font-medium`; `Badge accountTag` "Default" on the default row.
   - Detail line `text-xs text-muted-foreground`: email · organisation. System default: email from its `.claude.json`, or "Signed in" when unreadable.
   - State: tag text "Signed out" (attention tag) or "Can't tell" (attention tag, with the reason in the popover); signed in shows no tag (the email is the evidence).
   - Usage block (below).
   - Actions: signed out: `Button variant="outline" size="xs"` "Sign in again"; always the "More actions" menu (accounts only; System default has none). 44 px on coarse.
4. **States:** loading (three skeleton rows, `aria-busy` on the card); only System default (one row and the placeholder block "Add another Claude account to run a project on it." *(placeholder)*, Orca `AccountCardPlaceholder`); renaming (inline field); removing (dialog); signing in (row shows spinner and "Signing in…" while its dialog is open); error loading ("Couldn't load accounts. ‹reason›" with Try again, `role="alert"`).
5. **360 px:** `AccountCard` container query turns the row into a two-column grid (name and actions), usage below at full width.
6. **Keyboard path:** Add account → Refresh usage → Default select → per row: name (details popover if any) → Sign in again → More actions. Menu opens on its first item, Escape returns to the trigger.

**Remove account dialog** (`Dialog size="confirm"`, `role="alertdialog"`, Orca `accounts-pane-removal-dialogs.tsx` is the pattern): title "Remove ‹name›?"; body the TR-048 sentence; footer **Remove account** (destructive) and **Cancel** (default focus). Refused while sessions on it work or wait: body lists those sessions as links; only **Close**; no destructive button. Result: toast naming the projects that now follow the default (Toast with no action closes after 5 s).

## (b) Sign-in dialog (T21.05 events, T21.06)
`Dialog size="form"`, title "Sign in to Claude" *(placeholder)*; built from Orca `sign-in/HostAccountSignInPrompt.tsx` and `claude/claude-sign-in-link-menu.tsx`.
| State | What shows | Focus and announcement |
| --- | --- | --- |
| Choose | Primary `Button` "Open browser" (Orca's "Sign in with Claude"); secondary `Button variant="outline"` "Copy link" (Orca "Copy sign-in link instead"); a labelled `Input` "Paste code" with `Continue` (Orca "Enter this code on that page:" pattern) | Focus on "Open browser" |
| Waiting | `LoadingSpinner` and "Waiting for you to finish signing in…" *(placeholder)*; the link and code stay visible with Copy; **Cancel** | `role="status"`; focus on Cancel; 10-minute timer |
| Done | Closes; the new row appears and takes focus; toast "‹name› is signed in" *(placeholder)* | Focus returns to the row |
| Duplicate | `role="alert"` line naming the existing account, button "Use ‹name›" closes the dialog and focuses that row | |
| Failed, timed out | `role="alert"` line (TR-048 text) and **Try again** | Focus on Try again |
| Cancelled | Dialog closes, nothing added | Focus returns to Add account |
Copy-link confirmations are Orca's: "Copied", "Could not copy". The link is never shown inside the app's own web view (CP-37 AC 3 rule applies).

## (c) Project Context: Claude account (T21.07)
- Row **Claude account** in the project card, shown only when at least one account is added: `Field` + `Select` (Orca `ui/select.tsx`), options "Default (‹current default name›)" first, then System default, then each account; saved on pick, revert on a failed save, "Saved" status.
- Under it, in order of priority, one line at most (`text-xs`, icon + text, never colour alone):
  1. Resolved account signed out: `TriangleAlert` + "‹name› is signed out." + `Button variant="link"` "Sign in again" (opens the sign-in dialog for that account). `role="status"`.
  2. Saved id was removed: `Info` + "Now follows the default." until Juan picks again.
- Read-only summary (`dl`) shows "Claude account: ‹name›" like Auto mode. Archived project: read-only text, no select.

## (d) Labels and badges (T21.08)
| Place | What | Rule |
| --- | --- | --- |
| Board header | `AccountLabel` after the folder path in the meta line, then the `UsageChip` | Only with 2+ accounts. Meta line wraps under 640 px. |
| Task card | `AccountBadge` in the card's footer meta row, after status/due | Only when the session's account differs from the project's. Never in the title row or beside the grip; not interactive; the drag layer does not change. |
| Session header | `AccountLabel` + `UsageChip` always (with 2+ accounts), between the title and the Chat \| Terminal switch; moves into the header "More" menu as a disabled info item under 640 px | |
| Project and general session lists | Same label in each row's meta (`text-xs`), chip not in rows (too dense): chip only at the top of the list | |
| New-session page | Line "Runs on ‹name›" with its source in muted text "(project)" or "(default)", then the chip | See (e) |

## (e) Start disabled, signed out, composer
- New-session page, resolved account signed out: Start is `disabled` and `aria-describedby` points to the reason line right beside it: `TriangleAlert` + "‹name› is signed out. Sign in again to start." + **Sign in again** button. The reason is text next to the button (the v1 rule), not only a tooltip.
- Resolved account at 100% on either window: line under "Runs on": "‹name› has reached its ‹5h|wk› limit. It resets at ‹time›." Start stays enabled (Claude reports the limit itself, CP-74 then takes over).
- In a session: an `account-signed-out` answer shows Orca's composer notice (`composer/controls/NativeChatComposerNotices.tsx` pattern) above the box: "‹name› is signed out." + **Sign in again**; the draft is kept; Send is disabled until signed in.

## (f) Usage (T21.12 data, T21.13 UI)
**On the account row** (`AccountCardUsage`): two lines in a grid `[label][bar][percent]`, `text-xs tabular-nums`, width 12 rem (full width in the narrow container):
- Labels `5h` and `wk` (Orca's short labels; `wk` expands to "Weekly" in the accessible name). Percent is **used**, as Orca's default.
- Each line's accessible text is one sentence: "5h: 42% used, resets in 2h 10m". The bar is `aria-hidden`; the figures carry the meaning. Reset time as muted text under the lines: "Resets in 2h 10m" (the nearest) with the other window in the popover.
- **Tone follows Orca's thresholds:** under 80% used = foreground; 80% to 89% = warning (`text-status-warning-foreground`, 5.2:1 light) with a `TriangleAlert` icon; 90% and above = urgent (`text-destructive`, 4.9:1 light, 6.9:1 dark) with the icon; 100% replaces the figure with the word "Limit reached" *(placeholder)* and the reset time. Colour is never the only signal (WCAG 1.4.1). Bar fill `emerald-600`/`yellow-600`/`red-500` is decoration and is not relied on (fill against track is under 3:1; the figures and icon carry it).
- **Stale:** a reading older than 30 minutes shows the figures in `text-muted-foreground` and "as of ‹time›" (Orca shows the word "Stale"; ours says when).
- **Unavailable:** "Usage unavailable" plus the reason on one line (no subscription login; "Run Claude on this account to refresh its login"; network) and the Refresh button stays.
- **Spend line** (extra usage on): `text-xs` "Extra usage: ‹used› of ‹monthly limit› this month" in the account's currency *(placeholder)*.
- **Refreshing:** `motion-safe:animate-pulse` on the block (Orca), static under reduced motion, `aria-busy`.

**`UsageChip`** (board header, session header, list top, new-session page; never on card badges): text "‹name› · 5h 42%" (the tightest window, the higher percent, Orca's headline rule `usage-headline-sections.ts`), `text-xs tabular-nums text-muted-foreground`, with the tone icon from 80%. It is a `Button` (ghost-muted, xs, 44 px on coarse) named "Usage for ‹name›: ‹full sentence›" that opens a `Popover` (`w-80 max-w-[calc(100vw-1rem)]`) with both windows, resets, the spend line and a Refresh button. Hover alone never carries information (WCAG 1.4.13); keyboard opens it with Enter or Space, Escape closes and returns focus.

**Warning threshold (answer to the product owner's open call):** Orca's 80% warning and 90% urgent, 100% limit reached. Home does not show account usage (not designed; product owner's call, nothing in TR-049 asks for it).

## Tokens and states checked
Text pairs used here are all on the passing list in `accessibility.md` (warning foreground 5.2:1, destructive 4.9:1 light, muted 5.0:1 on `#f5f5f5`). Targets: 32 to 36 px with a mouse, 44 px on coarse. Reduced motion: no pulse, no spinner rotation. 360 px: row stacks, popover fits, meta line wraps. Not rendered or axe-tested.

## What the tickets now say (for the tech lead)
- **T21.06:** build `AccountsPane` on Orca's `AccountCard`, `AccountRowMoreMenu`, `AccountNameInlineEdit`; Settings section "Accounts" in the new Settings layout; dialogs on `ui/dialog`. Not on `src/ds`.
- **T21.07:** project card row as (c); `ui/select`.
- **T21.08:** `AccountLabel`, `AccountBadge`, Start disabled with reason as (d), (e); badge in the card's meta row, grip untouched.
- **T21.13:** `AccountCardUsage` and `UsageChip` as (f); thresholds 80/90/100.
