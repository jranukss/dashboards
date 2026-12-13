# E21 · Claude accounts per project (post-v2, proposed)

Status: todo · **not scheduled**: waits for Juan's TQ-026 (build it, and when). Every ticket here is `todo`; none may start before that answer. Created 2026-12-13 (tech lead) from Juan's question "can Command Center sign in multiple Claude Code accounts like Orca?" and his requirement the same day: **a Claude account per project**.

## Goal
Juan signs in more than one Claude account (for example personal and work), gives each project its account in the project's settings, and every task and session in that project runs on it. Projects without one follow a global default, which is his own `~/.claude` login (System default) unless he changes it. His own login keeps working exactly as today.

## What Juan can verify when it is done
- Settings → Accounts lists **System default** (his own login and its email) and every account he added, with email and organisation, and a **Default for new projects and general sessions** choice.
- **Add account** opens the real Claude sign-in in the browser (or copies the link for a private window, or takes a pasted code); the new account appears with its email. Adding the same account twice is refused with the reason.
- On a project's Context page, **Claude account** shows "Default (‹account›)" or a chosen account. A new chat or terminal session in that project runs on it; the session header names the account. Two projects on two accounts can have sessions working at the same time.
- The project board shows the project's account when Juan has more than one account; a card shows a badge only when its session runs on a different account than the project's.
- Hooks work for every account: a terminal session in a work project still moves its task to Waiting and back.
- Removing an account that a project uses moves that project back to the default (and says so); removing is refused while one of its sessions works or waits. A signed-out account blocks new sessions in its projects with **Sign in again**, it never silently switches them to another account.

## The model (ADR-022)
```
resolveAccount(project?, task?, settings)          shared/accounts.ts, pure, used by server and UI
  task.accountId        (only if TQ-028 = B)
  → project.accountId   (unset = follow default; a removed id counts as unset)
  → settings.defaultAccountId   (unset = System default)
  → 'system'
  returns { accountId, source, usable, reason? }   signed out → usable: false (TQ-030 A)

Session created  →  session.accountId = resolveAccount(...)   fixed for the session (TQ-029 A)
Every launch (start, continue, switch view, helper restart)
  → accountEnv(session.accountId) after claudeEnv()   System default: no env change
                                                      account: CLAUDE_CONFIG_DIR=<dataDir>/claude-accounts/<id>/home
  → refused before spawning if the account is not usable
  → if the account was removed: re-resolve from the project, rewrite session.accountId
General conversations, weekly sync, agenda, command bar → the global default (TQ-031 A)

Hook event → CC_APP_SESSION or Claude session_id → ClaudeSession → owner → task → project
           account = session record's accountId (never inferred from the path)
           transcript_path's home ≠ record's account → logged only
```

### Where it is stored (schema v6, one `migrate()` step; R-DATA-*)
| Field | Meaning |
| --- | --- |
| `settings.claudeAccounts[]` | `{ id, label, email?, orgName?, orgId?, addedAt, signedIn: 'yes' \| 'no' \| 'unknown', checkedAt? }`; no credentials, ever |
| `settings.defaultAccountId?` | the global default; unset = System default (`system`) |
| `Project.accountId?` | the project's account; unset = follow the global default |
| `ClaudeSession.accountId`, `TaskSession.accountId` | the account the session runs on, written at creation; migrated sessions get `system` |
| `Task.accountId?` | **only if TQ-028 = B** (per-task override) |
| `<dataDir>/claude-accounts/<id>/home` | the account's Claude home (login inside; never backed up or logged) |

## Design
`plan/v2/adr/ADR-022-multiple-claude-accounts.md` (proposed). Orca (`src/main/claude-accounts/`, commit d44fea39) is reading material only (ADR-019): read it from a fresh shallow clone in your scratch folder, never install, build or run it. Each adapted file starts with `// Adapted from stablyai/orca (MIT), commit d44fea39, <path>`. Orca picks one account for the whole app; the per-project resolver is ours.

### What we adapt from Orca, and what we leave
| Orca file (under `src/main/claude-accounts/`) | Use | Ticket |
| --- | --- | --- |
| `profiles/claude-profile-homes.ts`, `claude-profile-paths.ts` | adapt: home path per id, ownership marker | T21.01 |
| `profiles/setup/claude-profile-provisioning.ts` (incl. `CLAUDE_RUNTIME_STATE_ENTRIES`), `claude-profile-sharing.ts`, `claude-profile-settings.ts`, `claude-profile-history.ts`, `claude-profile-state.ts`, `claude-profile-report.ts` | adapt: link folders (junction on Windows), copy files, per-key `settings.json` sync with a digest record, history merged into links, shared `.claude.json` keys without `oauthAccount`, per-surface report | T21.02 |
| `profiles/routing/claude-account-usage-preparation.ts` (`claudeHostLaunchEnv`) | idea: System default sets no env; an account sets `CLAUDE_CONFIG_DIR` | T21.03 |
| `profiles/routing/claude-observed-config-dirs.ts` | idea: a home from a hook's `transcript_path` (`<home>/projects/<cwd>/<id>.jsonl`), used only for the mismatch log | T21.04 |
| `sign-in/claude-login-session.ts`, `claude-command-process.ts`, `claude-pasted-code-login.ts`, `claude-sign-in-browser.ts`, `claude-login-process-termination.ts` | adapt: `claude auth login` in the home, 10-minute timeout, copy-link, pasted code, cancel, end the process tree | T21.05 |
| `sign-in/claude-account-folder.ts`, `claude-duplicate-account.ts` | adapt: read `oauthAccount`; duplicate = same email and organisation (email alone when an org id is missing) | T21.05 |
| `selection/` (queue, restore on failure) | idea only: our store's single writer already serialises; the UI reverts on a failed save (`useSettingsSave`) | T21.06, T21.07 |
| `runtime-auth/keychain.ts` | adapt: the Keychain service name per config dir, deleted on removal | T21.09 |
| **Not taken:** `profiles/wsl/*`, `runtime-auth-service.ts` and login renewal, usage readings, `claude-profile-installed-router.ts`, the app-wide selection model | out of scope | none |

### Requirement lines this epic adds (proposed; written into `REQUIREMENTS.md` only after TQ-026 = build)
- **R-ACC-1** MUST keep System default = R-OS-1's home, always present, not removable, and never set `CLAUDE_CONFIG_DIR` for it.
- **R-ACC-2** MUST give each added account its own Claude home under the data folder and route every `claude` the app starts for it with `CLAUDE_CONFIG_DIR`.
- **R-ACC-3** MUST let each project choose an account, defaulting to the global default, which defaults to System default.
- **R-ACC-4** MUST record on each session the account it was created on and launch it on that account every time; a removed account falls back to the project's current account.
- **R-ACC-5** MUST install, repair and remove hooks in every account home, and map each hook event to its session, task and project through the session record.
- **R-ACC-6** MUST read transcripts and live session records from every home (R-OS-1 amended: "the Claude homes" = System default plus each account home, deduplicated by real path).
- **R-ACC-7** MUST refuse a duplicate account, and refuse to remove an account while a session on it is working or waiting.
- **R-ACC-8** MUST NOT start a session on a signed-out account, and MUST NOT silently move a project to another account.
- **R-ACC-9** MUST NOT read, copy, log, back up or send any credential or token; identity comes only from `.claude.json` `oauthAccount`.

### Product and design inputs
Copy (C-ACC-*), the Settings → Accounts card, the sign-in dialog, the project's account picker and the badges are owned by the product owner and the ux-designer: **TR-048** and **TR-049** in `requests.md`, held until TQ-026 is answered. T21.06, T21.07 and T21.08 cannot start until both are answered; their ACs name behaviour, and copy is marked "(copy: TR-048)".

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T21.01](T21.01-accounts-model-and-resolver.md) | Accounts, project and session account fields (schema v6), account homes and the resolver | TQ-026 | agent | M | no |
| [T21.02](T21.02-shared-state-in-account-homes.md) | Each account home shares Juan's settings, memory and history (Orca's provisioning) | T21.01 | agent | M | yes (T21.03, T21.05) |
| [T21.03](T21.03-launches-use-the-session-account.md) | Chat, terminal and lean calls launch on the session's account | T21.01 | agent | M | yes (T21.02, T21.05) |
| [T21.04](T21.04-hooks-and-reads-across-homes.md) | Hooks in every home; hook events and transcripts map back to session, project and account | T21.02, T21.03 | agent | M | no |
| [T21.05](T21.05-sign-in-an-account.md) | Sign in an account with the real Claude login, and know when it is signed out (helper side) | T21.01 | agent | M | yes (T21.02, T21.03) |
| [T21.06](T21.06-settings-accounts.md) | Settings → Accounts: list, add, rename, remove, global default | T21.03, T21.05, TR-048, TR-049 | agent | M | no |
| [T21.07](T21.07-project-account-picker.md) | The project's Claude account on its Context page | T21.06 | agent | S | no |
| [T21.08](T21.08-account-badges.md) | Account shown on the board, cards, session header, session lists and the new-session page | T21.07 | agent | M | no |
| [T21.09](T21.09-macos-keychain.md) | macOS, each account's Keychain login, cleared on removal | T21.05, T21.06, T19.02 | with Juan | S | yes |
| [T21.10](T21.10-real-accounts-acceptance.md) | Real-account acceptance on Windows with Juan | T21.04, T21.08, T19.01 | with Juan | S | no |

Order: T21.01 → (T21.02, T21.03, T21.05 in parallel worktrees) → T21.04 → T21.06 → T21.07 → T21.08 → T21.10; T21.09 on the Mac after T19.02.

**Per-task override (TQ-028):** not planned. If Juan picks B, one S ticket T21.11 follows T21.08: `Task.accountId?`, a picker in the task drawer ("Project's account (‹name›)" plus each account), the resolver's first step, the card badge rule unchanged. Estimate: S, about 4 files (model, resolver, drawer field, tests), because the resolver and badges already exist.

## Risks (tech lead)
1. **Hooks per home.** Hooks live in each home's `settings.json`; a home without them leaves terminal sessions on that account without Waiting/Working (ADR-009). T21.04 installs at add time and on every helper start, and Settings → Machine shows one hook line per home. Orca's per-key settings sync would also copy our `hooks` key; the installer stays the owner and its write is idempotent, so they never fight (T21.02 AC).
2. **Mapping back.** A hook or transcript must never decide the account: the session record does. Terminal sessions carry `CC_APP_SESSION`; chat sessions are matched by Claude's `session_id`; task runs by `task.session`. A Claude session started outside the app (Juan's own terminal) in an account home has no record and is ignored, as today.
3. **Scanning across homes (R-OS-1).** With shared history, `projects/` is one folder seen through links, so readers dedupe by real path or every transcript is found twice. `sessions/<pid>.json` is per home and is read from every home. If Juan picks TQ-027 B, T21.02 is dropped and T21.04 grows: every reader and the importer scan every home, and a session whose account is removed cannot continue.
4. **macOS Keychain.** A non-default `CLAUDE_CONFIG_DIR` stores the login under a hashed service name; removal must delete it. Setting the variable for System default would silently move Juan to an empty Keychain item: R-ACC-1, with a negative test in T21.03. Only Juan's Mac can prove it (T21.09).
5. **Windows sign-in.** `claude auth login` under a detached helper has no console and may not open the browser or may wait on stdin. T21.05 reads the link from the CLI output and opens it through our opener (T14.05), offers copy-link and pasted-code, and ends the whole process tree on cancel or timeout (T17.08's conhost lesson). Logins land in `<home>\.credentials.json` under `%APPDATA%` with the user-only ACL; T21.01 keeps them out of backups, logs and the v1 import copy.
6. **Junctions.** Removal must unlink junctions, never recurse through them, or it deletes Juan's real history (T21.06 negative AC, unit test on a fixture junction).
7. **Wrong-account work.** A work project that silently ran on a personal account is the costly failure. Hence: signed out blocks (TQ-030 A), removal falls back only by Juan's own action and the Context page says so, and the session header always names the account.
8. **CLI internals.** The login command, `.claude.json` shape and Keychain naming can change between CLI versions. T21.05 and T21.09 record the CLI version tested; an unreadable identity shows "can't tell" (`signedIn: 'unknown'`), never a wrong email.
9. **Background helper.** Sessions keep running after quit (ADR-020). Changing a project's account never touches running or existing sessions (TQ-029 A); only new sessions use it.
