# E21 · Claude accounts per project, with usage limits

Status: todo · **scheduled now** (Juan, 2026-12-13: TQ-026 = B, build alongside the v2 release tickets). Created 2026-12-13 (tech lead) from Juan's question "can Command Center sign in multiple Claude Code accounts like Orca?", his rule the same day (**a Claude account per project**) and his answer TQ-034 = B (**usage limits per account, like Orca**).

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
Open: **TQ-035** (may the app read login tokens to fetch usage itself?), **TQ-036** (wrap Juan's own status line for live terminal usage?), **TQ-037** (which usage figures), **TQ-038** (when `e21` merges relative to the v2 release). The tickets are planned with the recommendations, marked "assumed, pending".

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

Usage (no token read by our code)
  live:      chat stream rate_limit_event  → usage book[session.accountId]
  on demand: idle SDK query with accountEnv → usage_EXPERIMENTAL request (the CLI fetches with its own login)
             on Settings open / Refresh / turn end, at most once per 5 min per account
  cache:     <dataDir>/account-usage.json (not the store) → SSE accounts.usage → UI
```

### Where it is stored (schema v6, one `migrate()` step; R-DATA-*)
| Field | Meaning |
| --- | --- |
| `settings.claudeAccounts[]` | `{ id, label, email?, orgName?, orgId?, addedAt, signedIn: 'yes' \| 'no' \| 'unknown', checkedAt? }`; no credentials, ever |
| `settings.defaultAccountId?` | the global default; unset = System default (`system`) |
| `Project.accountId?` | the project's account; unset = follow the global default |
| `ClaudeSession.accountId`, `TaskSession.accountId` | the account the session runs on, written at creation; migrated sessions get `system` |
| `<dataDir>/claude-accounts/<id>/home` | the account's Claude home (login inside; never backed up or logged) |
| `<dataDir>/account-usage.json` | last usage per account with its time and source (outside the store) |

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
| `src/main/rate-limits/providers/claude/claude-usage-window.ts`, `claude-live-usage-session-reports.ts`, `claude-usage-result.ts` | ideas: window equality, reset detection, bounded per-session tracking | T21.12 |
| **Not taken (now):** `claude-oauth-credentials.ts` and `claude-oauth-usage-request.ts` (token read and direct endpoint: TQ-035), `src/main/claude/hooks/statusline-script.ts` and `statusline-install.ts` (status line: TQ-036), `claude-reset-grant-client.ts`, `profiles/wsl/*`, login renewal, the app-wide selection model | | none |

### Requirement lines (written into `REQUIREMENTS.md` by the tech lead with T21.01)
- **R-ACC-1** MUST keep System default = R-OS-1's home, always present, not removable, and never set `CLAUDE_CONFIG_DIR` for it.
- **R-ACC-2** MUST give each added account its own Claude home under the data folder and route every `claude` the app starts for it with `CLAUDE_CONFIG_DIR`.
- **R-ACC-3** MUST let each project choose an account, defaulting to the global default, which defaults to System default.
- **R-ACC-4** MUST record on each session the account it was created on and launch it on that account every time; a removed account falls back to the project's current account.
- **R-ACC-5** MUST install, repair and remove hooks in every account home, and map each hook event to its session, task and project through the session record.
- **R-ACC-6** MUST read transcripts and live session records from every home (R-OS-1 amended: "the Claude homes" = System default plus each account home, deduplicated by real path).
- **R-ACC-7** MUST refuse a duplicate account, and refuse to remove an account while a session on it is working or waiting.
- **R-ACC-8** MUST NOT start a session on a signed-out account, and MUST NOT silently move a project to another account.
- **R-ACC-9** MUST NOT read, copy, log, back up or send any credential or token; identity comes only from `.claude.json` `oauthAccount` (pending TQ-035: a B answer would allow a token read for usage only).
- **R-ACC-10** MUST show each account's five-hour and weekly usage with reset times, from the chat stream and from the CLI's own usage request, without background polling (at most once per 5 minutes per account).
- **R-ACC-11** MUST show "Usage unavailable" or the last value with its time when usage cannot be read; never a made-up 0 %.

### Product and design inputs
**TR-048** (product owner) and **TR-049** (ux-designer) are ready for the main thread to relay (2026-12-13), with the usage meters added. T21.06, T21.07, T21.08 and T21.13 cannot start until both are answered; their ACs name behaviour, and copy is marked "(copy: TR-048)".

## Order, and the conflict with the v2 release (TQ-038)

**The conflict, plainly.** T19.01 (Windows installer and move from v1) and T19.03 (real Claude acceptance) are Juan's sign-off that the app installs, migrates his data, launches Claude in chat and terminal, and gets status through hooks. E21 changes exactly those things: every launch path (T21.03), the hooks installer (T21.04), and the store schema v5 → v6 (T21.01). Whatever is signed off before E21 lands must be partly signed off again after it. And T21.06 to T21.08 and T21.13 wait on product and design answers, so the whole of E21 cannot land quickly.

**Plan (recommended, assumed pending TQ-038 A):**
1. The main thread creates the integration branch **`e21` from `v2`** now. E21 ticket worktrees branch from `e21` (`git worktree add "C:\Users\Juan Ramirez\Documents\dashboards-wt\<id>" -b ticket/<id> e21`) and approved tickets merge into `e21`, not `v2`. Plan files and status stay on `v2`.
2. Agents start E21 now: T21.01 → (T21.02, T21.03, T21.05 in parallel) → (T21.04, T21.12 in parallel) → then the UI tickets as TR-048 and TR-049 are answered: T21.06 → T21.07 → T21.08 → T21.13.
3. Juan runs T19.01 → T19.02 → T19.03 → T19.04 on the **`v2` tip as it is**, untouched by E21. v2 ships as tested.
4. After T19.03 is signed off and every E21 agent ticket is done, the main thread merges `e21` into `v2` (one full `npm run verify` on the result).
5. **T21.10** (with Juan, Windows) installs the merged build over the released v2 and re-checks T19.01's data steps and T19.03's launch and hooks steps, plus all of E21. **T21.09** (with Juan, macOS) follows T19.02 and the merge.

**What gets re-checked after the release** (T21.10 AC 9): the upgrade migrates the store to v6 with nothing lost; hooks in Juan's home are repaired to the new entry; chat, terminal, switch, quit-and-keep-running and Waiting through hooks pass on System default. Nothing from T19.02 (macOS build) or T19.04 (docs) needs re-doing beyond T21.09 and a README line for accounts in a later doc pass.

Other options are in TQ-038: B, merge E21's backend (T21.01 to T21.05, T21.12) into `v2` before T19.01, so the release sign-off covers it and only the UI comes later; C, hold the v2 release until all of E21 is done.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T21.01](T21.01-accounts-model-and-resolver.md) | Accounts, project and session account fields (schema v6), account homes and the resolver | none | agent | M | no |
| [T21.02](T21.02-shared-state-in-account-homes.md) | Each account home shares Juan's settings, memory and history (Orca's provisioning) | T21.01 | agent | M | yes (T21.03, T21.05) |
| [T21.03](T21.03-launches-use-the-session-account.md) | Chat, terminal and lean calls launch on the session's account | T21.01 | agent | M | yes (T21.02, T21.05) |
| [T21.05](T21.05-sign-in-an-account.md) | Sign in an account with the real Claude login, and know when it is signed out (helper side) | T21.01 | agent | M | yes (T21.02, T21.03) |
| [T21.04](T21.04-hooks-and-reads-across-homes.md) | Hooks in every home; hook events and transcripts map back to session, project and account | T21.02, T21.03 | agent | M | yes (T21.12) |
| [T21.12](T21.12-account-usage-reading.md) | The helper knows each account's usage limits (live from chat, fetched by the CLI on demand) | T21.03 | agent | M | yes (T21.04, T21.05) |
| [T21.06](T21.06-settings-accounts.md) | Settings → Accounts: list, add, rename, remove, global default | T21.03, T21.05, TR-048, TR-049 | agent | M | no |
| [T21.07](T21.07-project-account-picker.md) | The project's Claude account on its Context page | T21.06 | agent | S | no |
| [T21.08](T21.08-account-badges.md) | Account shown on the board, cards, session header, session lists and the new-session page | T21.07 | agent | M | no |
| [T21.13](T21.13-account-usage-ui.md) | Usage limits on Settings → Accounts and next to every account label | T21.12, T21.08, TR-048, TR-049 | agent | M | no |
| [T21.09](T21.09-macos-keychain.md) | macOS, each account's Keychain login, cleared on removal | T21.05, T21.06, T21.13, T19.02, `e21` merged | with Juan | S | yes |
| [T21.10](T21.10-real-accounts-acceptance.md) | Real-account acceptance on Windows with Juan, and the re-check of the v2 release sign-off | T21.04, T21.08, T21.13, T19.01, T19.03, `e21` merged | with Juan | S | no |

Not created unless Juan asks: a per-task account (TQ-028 = A); Orca's direct usage endpoint with a token read (only if TQ-035 = B); live terminal usage through a status line (only if TQ-036 = B). Each would be one S or M ticket after T21.12.

## Risks (tech lead)
1. **Hooks per home.** A home without hooks leaves terminal sessions on that account without Waiting/Working (ADR-009). T21.04 installs at add time and on every helper start; Settings → Machine shows one line per home. The settings sync copies our `hooks` key too; the installer stays the owner and its write is idempotent.
2. **Mapping back.** A hook or transcript never decides the account: the session record does. A Claude session started outside the app in an account home has no record and is ignored.
3. **Scanning across homes (R-OS-1).** Shared `projects/` is one folder seen through links: dedupe by real path. `sessions/<pid>.json` is per home.
4. **macOS Keychain.** Removal deletes the account's item. Setting `CLAUDE_CONFIG_DIR` for System default would move Juan to an empty item: R-ACC-1, negative test in T21.03, proven on his Mac in T21.09.
5. **Windows sign-in.** No console under the detached helper: T21.05 reads the link from the CLI, opens it through our opener, offers copy-link and pasted-code, ends the whole tree on cancel or timeout. Logins in `<home>\.credentials.json` stay out of backups, logs and the v1 import copy.
6. **Junctions.** Removal unlinks, never recurses (T21.06 negative AC).
7. **Wrong-account work.** Signed out blocks; removal falls back only by Juan's own action; the header always names the account.
8. **CLI and SDK internals.** The login command, `.claude.json` shape, Keychain naming and **the experimental usage request** can change between versions. T21.05, T21.09, T21.12 record the versions tested; failures show "can't tell" or "Usage unavailable". If the usage request is removed, chat sessions still report live; TQ-035 B is the fallback.
9. **Usage from terminal sessions.** The terminal (TUI) gives usage only through the status line, and Juan already has his own status line, so with TQ-036 = A terminal-only accounts update through the on-demand fetch (Settings open, Refresh, turn end), not live.
10. **Release overlap.** Covered by the order above; the cost is a second, shorter acceptance (T21.10) on the upgrade.
11. **Background helper.** Changing a project's account never touches running or existing sessions; only new sessions use it.
