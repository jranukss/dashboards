# E21 · Claude accounts per project, with usage limits

Status: todo · **scheduled now, before the v2 release** (Juan, 2026-12-13: TQ-026 = B build now; TQ-038 = C hold the v2 release, T19.01 to T19.04, until E21 is done). Created 2026-12-13 (tech lead) from Juan's question "can Command Center sign in multiple Claude Code accounts like Orca?", his rule the same day (**a Claude account per project**) and his answer TQ-034 = B (**usage limits per account, like Orca**).

## Goal
Juan signs in more than one Claude account (for example personal and work), gives each project its account in the project's settings, and every task and session in that project runs on it. Projects without one follow a global default, which is his own `~/.claude` login (System default) unless he changes it. He sees each account's five-hour and weekly usage. His own login keeps working exactly as today.

## What Juan can verify when it is done
- Settings → Accounts lists **System default** (his own login and its email) and every account he added, with email, organisation, five-hour and weekly usage with reset times, and a **Default for new projects and general sessions** choice.
- **Add account** opens the real Claude sign-in in the browser (or copies the link for a private window, or takes a pasted code); the new account appears with its email. Adding the same account twice is refused with the reason.
- On a project's Context page, **Claude account** shows "Default (‹account›)" or a chosen account. A new chat or terminal session there runs on it; the session header names the account and its five-hour usage. Two projects on two accounts can have sessions working at the same time.
- The board header shows the project's account and usage when he has more than one account; a card shows a badge only when its session runs on a different account than the project's.
- Hooks work for every account. Removing an account that a project uses moves that project back to the default (and says so); removing is refused while one of its sessions works or waits. A signed-out account blocks new sessions with **Sign in again**; it never silently switches accounts.
- On macOS the same, with each account's Keychain login removed when the account is.

## Juan's answers (2026-12-13)
TQ-026 = B (build now, alongside T19.01 to T19.04) · TQ-027 = A (share everything but the login) · TQ-028 = A (no per-task account; the T21.11 idea is dropped and the number is not used) · TQ-029 = A (sessions keep their account) · TQ-030 = A (signed out blocks) · TQ-031 = A (no project = global default) · TQ-032 = yes (System default fixed) · TQ-033 = yes (macOS in E21) · TQ-034 = **B** (usage limits like Orca; changed from the recommendation).
Then: **TQ-035 = C** (usage the Orca way: the app reads the account's OAuth token, in memory, and calls the usage endpoint) · **TQ-036 = A** (Juan's own status line left alone) · **TQ-037 = C** (Orca's set: `5h`, `wk`, extra-usage spend; no per-model rows) · **TQ-038 = C** (hold the v2 release until E21 is done; no separate branch). No E21 question is open.

## The model (ADR-022, accepted)
```
resolveAccount(project?, settings)                  shared/accounts.ts, pure, used by server and UI
  project.accountId     (unset = follow default; a removed id counts as unset)
  → settings.defaultAccountId   (unset = System default)
  → 'system'
  returns { accountId, source, usable, reason? }    signed out → usable: false

Session created  →  session.accountId = resolveAccount(...)   fixed for the session
Every launch (start, continue, switch view, helper restart)
  → accountEnv(session.accountId) after claudeEnv()   System default: no env change
                                                      account: CLAUDE_CONFIG_DIR=<dataDir>/claude-accounts/<id>/home
  → refused before spawning if the account is not usable
  → if the account was removed: re-resolve from the project, rewrite session.accountId
General conversations, weekly sync, agenda, command bar → the global default

Hook event → CC_APP_SESSION or Claude session_id → ClaudeSession → owner → task → project
           account = session record's accountId (never inferred from the path)

Usage (Orca's way, TQ-035 = C)
  fetch:  token = <home>/.credentials.json claudeAiOauth.accessToken | macOS Keychain item of the home
          (read per fetch, memory only) → GET api.anthropic.com/api/oauth/usage, 10 s, Claude's proxy lookup
          at helper start; every 15 min per account while a window is connected; Refresh (≥ 30 s); turn end (≥ 5 min)
          401/403 → unavailable, retry in 1 h; 429 → next slot; never refresh or write a credential
  live:   chat stream rate_limit_event → usage book[session.accountId] (between fetches)
  cache:  <dataDir>/account-usage.json, figures only (not the store) → SSE accounts.usage → UI
```

### Where it is stored (schema v6, one `migrate()` step; R-DATA-*)
| Field | Meaning |
| --- | --- |
| `settings.claudeAccounts[]` | `{ id, label, email?, orgName?, orgId?, addedAt, signedIn: 'yes' \| 'no' \| 'unknown', checkedAt? }`; no credentials, ever |
| `settings.defaultAccountId?` | the global default; unset = System default (`system`) |
| `Project.accountId?` | the project's account; unset = follow the global default |
| `ClaudeSession.accountId`, `TaskSession.accountId` | the account the session runs on, written at creation; migrated sessions get `system` |
| `<dataDir>/claude-accounts/<id>/home` | the account's Claude home (login inside; never backed up or logged) |
| `<dataDir>/account-usage.json` | last usage per account (`5h`, `wk`, extra spend) with its time and source; figures only, never a token (outside the store) |

## Design
`plan/v2/adr/ADR-022-multiple-claude-accounts.md` (accepted 2026-12-13). Orca is reading material only (ADR-019): read it from a fresh shallow clone (521097c8; upstream history was force-updated on 2026-12-13) in your scratch folder, never install, build or run it. Each adapted file starts with `// Adapted from stablyai/orca (MIT), commit 521097c8, <path>`. Orca picks one account for the whole app; the per-project resolver is ours.

### What we adapt from Orca, and what we leave
| Orca file | Use | Ticket |
| --- | --- | --- |
| `src/main/claude-accounts/profiles/claude-profile-homes.ts`, `claude-profile-paths.ts` | adapt: home path per id, ownership marker | T21.01 |
| `…/profiles/setup/claude-profile-provisioning.ts` (incl. `CLAUDE_RUNTIME_STATE_ENTRIES`), `claude-profile-sharing.ts`, `claude-profile-settings.ts`, `claude-profile-history.ts`, `claude-profile-state.ts`, `claude-profile-report.ts` | adapt: link folders (junction on Windows), copy files, per-key `settings.json` sync, history merged into links, shared `.claude.json` keys without `oauthAccount`, per-surface report | T21.02 |
| `…/profiles/routing/claude-account-usage-preparation.ts` (`claudeHostLaunchEnv`) | idea: System default sets no env | T21.03 |
| `…/profiles/routing/claude-observed-config-dirs.ts` | idea: a home from a hook's `transcript_path`, for the mismatch log only | T21.04 |
| `…/sign-in/claude-login-session.ts`, `claude-command-process.ts`, `claude-pasted-code-login.ts`, `claude-sign-in-browser.ts`, `claude-login-process-termination.ts`, `claude-account-folder.ts`, `claude-duplicate-account.ts` | adapt: `claude auth login`, 10-minute timeout, copy link, pasted code, cancel, identity, duplicates | T21.05 |
| `…/runtime-auth/keychain.ts` | adapt: Keychain service name per config dir, deleted on removal | T21.09 |
| `src/main/rate-limits/providers/claude/claude-oauth-usage-request.ts`, `claude-oauth-credentials.ts`, `claude-settings-proxy.ts`, `claude-active-usage-fetch.ts`, `claude-usage-window.ts`, `claude-usage-result.ts`, `claude-usage-credits.ts`; `src/main/rate-limits/service/service-types.ts` (cadence) | adapt: the usage request, token read, proxy lookup, rejected-token backoff, window and spend shapes (TQ-035 = C) | T21.12 (macOS Keychain read: T21.09) |
| `src/renderer/src/components/status-bar/usage/*` labels, `settings/accounts/account-card-usage.tsx`, `ApiSpendChip.tsx` | ideas: `5h` / `wk`, percent used, tightest window as headline, spend (TQ-037 = C) | T21.13 |
| **Not taken:** `src/main/claude/hooks/statusline-script.ts`, `statusline-install.ts` (TQ-036 = A), `claude-reset-grant-client.ts`, per-model weekly rows, `profiles/wsl/*`, login renewal, the app-wide selection model | | none |

### Requirement lines (written into `REQUIREMENTS.md` by the tech lead with T21.01)
- **R-ACC-1** MUST keep System default = R-OS-1's home, always present, not removable, and never set `CLAUDE_CONFIG_DIR` for it.
- **R-ACC-2** MUST give each added account its own Claude home under the data folder and route every `claude` the app starts for it with `CLAUDE_CONFIG_DIR`.
- **R-ACC-3** MUST let each project choose an account, defaulting to the global default, which defaults to System default.
- **R-ACC-4** MUST record on each session the account it was created on and launch it on that account every time; a removed account falls back to the project's current account.
- **R-ACC-5** MUST install, repair and remove hooks in every account home, and map each hook event to its session, task and project through the session record.
- **R-ACC-6** MUST read transcripts and live session records from every home (R-OS-1 amended: "the Claude homes" = System default plus each account home, deduplicated by real path).
- **R-ACC-7** MUST refuse a duplicate account, and refuse to remove an account while a session on it is working or waiting.
- **R-ACC-8** MUST NOT start a session on a signed-out account, and MUST NOT silently move a project to another account.
- **R-ACC-9** MUST read a login credential only for the usage request (R-ACC-10): the account's OAuth access token, read per request from its home's `.credentials.json` or its macOS Keychain item, held in memory for that request only, and never stored, cached, logged, copied, backed up, put in an error, or sent anywhere but `api.anthropic.com`. MUST NOT refresh or write any credential. Identity comes only from `.claude.json` `oauthAccount`. (Amended 2026-12-13, Juan TQ-035 = C.)
- **R-ACC-10** MUST show each account's five-hour and weekly usage (percent used, time to reset) and the extra-usage spend, fetched from the OAuth usage endpoint with a 10 s timeout and Claude's proxy settings, at helper start, every 15 minutes per account only while an app window is connected, on Refresh (at most every 30 s) and after a turn (at most every 5 minutes); chat sessions' live rate-limit events update it between fetches.
- **R-ACC-11** MUST show "Usage unavailable" with the reason, or the last value with its time when older than 30 minutes, when usage cannot be read; never a made-up 0 %; a rejected token is not retried for 1 hour.

### Product and design inputs
**TR-048** (product owner) and **TR-049** (ux-designer) are ready for the main thread to relay (2026-12-13), with the usage meters in Orca's set and display. T21.06, T21.07, T21.08 and T21.13 cannot start until both are answered; their ACs name behaviour, and copy is marked "(copy: TR-048)".

## Order: E21 first, then the v2 release (TQ-038 = C)

Juan, 2026-12-13: hold the v2 release until all of E21 is done. So:
- **No separate branch.** E21 tickets branch from `v2` and merge into `v2` like every other v2 ticket (`git worktree add "C:\Users\Juan Ramirez\Documents\dashboards-wt\<id>" -b ticket/<id> v2`).
- **Agents, now** (up to three at a time):
  1. **T21.01** (ready now; the only E21 ticket with no open dependency).
  2. After T21.01: **T21.02, T21.03, T21.05** in parallel.
  3. After T21.03: **T21.12**; after T21.02 and T21.03: **T21.04** (T21.04 and T21.12 may run together; with T21.05 still running that is three).
  4. ~~When TR-048 and TR-049 are answered~~ **2026-12-13: TR-049 answered in Orca's look (`handoff/orca-look/accounts.md`); E21's UI builds on Orca's pieces, after the screen it adds to is restyled (ADR-024 decision 5):** **T21.06** after T23.13 (Settings layout) → **T21.07** after T23.12 (project pages) → **T21.08** after T23.10 (board) and T23.12 → **T21.13**. Copy from TR-048 may follow; the designer's placeholders are used until then.
- **With Juan, Windows:** **T21.10** on an unpacked build with a fresh data folder, once every agent ticket is done. It comes **before T19.01**.
- **Release, re-sequenced:** **T19.01** (now depends on T21.10, and since 2026-12-13 also on T26.27 and T23.19, chat parity, Q-087 A; the move from v1 migrates to schema v6) → **T19.02** (macOS `.dmg`) → **T21.09** (macOS accounts and Keychain, with Juan) and **T19.03** (real Claude acceptance, now with one session on a second account) → **T19.04** (now depends on T21.09 too).
- The release sign-off (T19.01, T19.03) therefore covers E21's launch paths, hooks installer and schema once; nothing is re-checked twice. The cost: v2 ships after E21, and E21's UI waits on TR-048 and TR-049.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T21.01](T21.01-accounts-model-and-resolver.md) | Accounts, project and session account fields (schema v6), account homes and the resolver | none | agent | M | no |
| [T21.02](T21.02-shared-state-in-account-homes.md) | Each account home shares Juan's settings, memory and history (Orca's provisioning) | T21.01 | agent | M | yes (T21.03, T21.05) |
| [T21.03](T21.03-launches-use-the-session-account.md) | Chat, terminal and lean calls launch on the session's account | T21.01 | agent | M | yes (T21.02, T21.05) |
| [T21.05](T21.05-sign-in-an-account.md) | Sign in an account with the real Claude login, and know when it is signed out (helper side) | T21.01 | agent | M | yes (T21.02, T21.03) |
| [T21.04](T21.04-hooks-and-reads-across-homes.md) | Hooks in every home; hook events and transcripts map back to session, project and account | T21.02, T21.03 | agent | M | yes (T21.12) |
| [T21.12](T21.12-account-usage-reading.md) | The helper reads each account's usage limits the Orca way (OAuth usage endpoint), plus live chat reports | T21.03 | agent | M | yes (T21.04, T21.05) |
| [T21.06](T21.06-settings-accounts.md) | Settings → Accounts: list, add, rename, remove, global default | T21.03, T21.05, TR-048, TR-049 | agent | M | no |
| [T21.07](T21.07-project-account-picker.md) | The project's Claude account on its Context page | T21.06 | agent | S | no |
| [T21.08](T21.08-account-badges.md) | Account shown on the board, cards, session header, session lists and the new-session page | T21.07 | agent | M | no |
| [T21.13](T21.13-account-usage-ui.md) | Usage limits on Settings → Accounts and next to every account label | T21.12, T21.08, TR-048, TR-049 | agent | M | no |
| [T21.10](T21.10-real-accounts-acceptance.md) | Real-account acceptance on Windows with Juan, before the v2 release tickets | T21.04, T21.08, T21.13 | with Juan | S | no |
| [T21.09](T21.09-macos-keychain.md) | macOS, each account's Keychain login (read for usage, cleared on removal) | T21.05, T21.06, T21.12, T21.13, T19.02 | with Juan | S | yes |

Release tickets changed: T19.01 depends on T21.10; T19.04 depends on T21.09.

Not created: a per-task account (TQ-028 = A); a status-line usage source (TQ-036 = A).

## Risks (tech lead)
1. **Hooks per home.** A home without hooks leaves terminal sessions on that account without Waiting/Working (ADR-009). T21.04 installs at add time and on every helper start; Settings → Machine shows one line per home. The settings sync copies our `hooks` key too; the installer stays the owner and its write is idempotent.
2. **Mapping back.** A hook or transcript never decides the account: the session record does. A Claude session started outside the app in an account home has no record and is ignored.
3. **Scanning across homes (R-OS-1).** Shared `projects/` is one folder seen through links: dedupe by real path. `sessions/<pid>.json` is per home.
4. **macOS Keychain.** Removal deletes the account's item. Setting `CLAUDE_CONFIG_DIR` for System default would move Juan to an empty item: R-ACC-1, negative test in T21.03, proven on his Mac in T21.09.
5. **Windows sign-in.** No console under the detached helper: T21.05 reads the link from the CLI, opens it through our opener, offers copy-link and pasted-code, ends the whole tree on cancel or timeout. Logins in `<home>\.credentials.json` stay out of backups, logs and the v1 import copy.
6. **Junctions.** Removal unlinks, never recurses (T21.06 negative AC).
7. **Wrong-account work.** Signed out blocks; removal falls back only by Juan's own action; the header always names the account.
8. **CLI internals and an undocumented endpoint.** The login command, `.claude.json` and `.credentials.json` shapes, Keychain naming and the **OAuth usage endpoint** can change between versions. T21.05, T21.09, T21.12 record the versions tested; failures show "can't tell" or "Usage unavailable"; chat sessions still report live.
9. **The token (TQ-035 = C).** The app now reads a live credential. Held in memory per request only; code review and T21.12 AC 9 and AC 10 check it never reaches a log, cache, error, event or answer, and that no credential is written. A rejected token is not retried for an hour, so the app never hammers the endpoint. On macOS the Keychain read may prompt (T21.09). Usage from terminal-only work updates on the 15-minute cadence, not live (TQ-036 = A).
10. **Release waits.** v2 ships after E21 (TQ-038 = C); the release sign-off covers E21 once.
11. **Background helper.** Changing a project's account never touches running or existing sessions; only new sessions use it.

## Batches (2026-12-13)
Juan approved the simplified pipeline: one engineer run per batch, one commit per sub-ticket, every acceptance criterion kept; QA only for batches with UI or board drag. Scope unchanged. Full table: `../../batches.md`.

| Batch | Sub-tickets | Depends on | Pipeline |
| --- | --- | --- | --- |
| B21.01 | T21.04 | T21.02, T21.03 | review → QA → merge |
| B21.02 | T21.05 | T21.01 | review → merge (no QA) |
| B21.03 | T21.12 | T21.03 | review → merge (no QA) |
| B21.04 | T21.06, T21.07 | B21.02, B22.03, B23.07, B23.08, T21.03 | review → QA → merge |
| B21.05 | T21.08, T21.13 | B21.03, B21.04, B23.06, B23.07 | review → QA → merge (touches board drag) |
| B21.06 | T21.10 | B21.01, B21.05 | with Juan |
| B21.07 | T21.09 | B21.02, B21.03, B21.04, B21.05, T19.02 | with Juan |
