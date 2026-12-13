# Settings on Orca's look: appearance, and where the new controls go

Sources: Orca `components/settings/` (`appearance/`, `chat/`, `voice/`, `accounts/`, `navigation/`, `section-layout/`), `components/native-chat/appearance/`, `usage/`, `composer/`; chat parity `usage-mcp-session.md` (CP-75, CP-76, CP-84), `composer.md` (CP-46, CP-48). Layout of the Settings page: **DQ-022 = A, Juan 2026-12-13**.

## 1. Settings page layout (DQ-022 = A, decided)
Orca's: a left list of sections (`SettingsSidebar`, `w-64`, search box on top) and one section's pane at a time (`SettingsSection isActive`), content `max-w-[784px]`, sections inside a pane stacked with `space-y-10`, rows from `SettingsGroup` / `SearchableSetting`. Under 768 px the list opens as a left `Sheet` (`w-72 max-w-full`) from a "Sections" button in the page header.

| Section (sidebar order) | Holds | Owner of the rows |
| --- | --- | --- |
| Machine | Claude CLI, Claude Code version, Claude CLI home, Terminal host rows as v2 keeps them, Google Calendar, Claude Code hooks (Install / Remove), Command Center data folder, Background helper (Stop, **Quit and stop Claude**, Copy path), Check again | v1 + v2 `settings.md`, unchanged rows |
| Claude | Background runs / Auto mode explanation and the list of projects that start in Auto, Claude model and its cost line, Notifications On/Off | unchanged |
| Accounts | System default and added accounts, sign-in, usage meters (E21, T21.06, TR-049) | built from Orca `settings/accounts/account-card.tsx`, `account-card-usage.tsx`, `AccountsPane.tsx` |
| **Chat** | **Behavior**: auto-continue (CP-75) and the other chat behaviours the CP items define | Orca `settings/chat/` |
| **Voice** | **Dictation** (CP-46) | Orca `settings/voice/` |
| Appearance | Theme, Zoom, Reduce visual effects, **Chat UI** group | Orca `settings/appearance/` |

Search: Orca's settings search box is kept (`matchesSettingsSearch`), but only over our rows. Each setting has an `id` so other screens deep-link to it (Orca's `targetSectionId`). Saving, "Saved" status line (`role="status"`, 2 s), 409 handling and the keyboard path are the v1 rules, unchanged.

## 2. Orca's appearance settings: what we take
Orca's Appearance pane (`AppearancePane.tsx`) has three groups plus a Chat UI group (`appearance/chat/`). Verdict per row, with the reason.

| Orca setting | Orca control | Ours | Reason |
| --- | --- | --- | --- |
| Theme | `SettingsSegmentedControl` System / Light / Dark (+ "Browse themes", light and dark theme slots) | **Take** the segmented control only. Caption as v1. Applies immediately, `.dark` class on the root. | Plugins and theme slots are out (no plugin store). Themes = Orca's two built-in palettes (light, dark). |
| Editor theme | Code theme per app theme | **Not a setting.** Code blocks and diffs use Orca's default light and dark Shiki themes. | No editor in the app. |
| UI zoom | `UIZoomControl` (min/max, Reset) | **Take**, label "Zoom". | Helps 200% reflow checks (WCAG 1.4.4, 1.4.10) and low vision; Electron zoom factor. |
| IDE font | UI font family | **Not taken.** Geist stays. | Out of scope; one less thing to break layout. |
| Language | UI language | **Not taken.** | Localisation out (ADR-019). |
| Titlebar app name, tiling mode, window material, app icon, system tray, menu bar icon, status bar toggles, sidebar, worktree card layout | various | **Not taken.** | Tray and window rules are settled (TQ-019, TQ-022); the rest has no counterpart. |
| Reduce visual effects | `ReduceVisualEffectsSetting` switch | **Take**, default **On when the OS asks for reduced motion**, user can override. | Honors reduced motion (F-148). |
| Terminal appearance (font, cursor, themes, import) | `terminal/appearance` | **Not taken.** Terminal follows the app theme (DQ-013). | Out of scope. |
| **Chat UI** group | | | |
| Font family | `ChatFontFamilySetting` (Same as IDE font / System font / list) | **Take** (System font, Geist, a list of installed fonts is not needed: two options). | |
| Text size | stepper, default 13 px, 12 to 28 | **Take** | CP-84 |
| Code text size | default 12 px, 12 to 24 | **Take** | |
| Line height | default 1.5, 1.2 to 2.2 | **Take** | WCAG 1.4.12 friendly |
| Width | Comfortable (46rem) / Wide (60rem) / Full | **Take** | CP-84 |
| Contrast | slider Softer to Sharper, 50 to 150, default 100 | **Take, full range.** The slider only scales the body-text mix (`nativeChatContrastMix`: 88% at 100, 64% light / 56% dark at 50). Computed at the Softer end: about 6.0:1 on white and 5.9:1 on the dark chat canvas, so every position passes 4.5:1 (checked, no finding). Faint and hint text do not move with it. | |
| Match terminal interface | follow terminal colours | **Not taken.** | Terminal themes out. |
| Reset chat appearance | button | **Take** ("Reset") | CP-84 AC 2 |

**Quick access in the session header** (Orca `appearance/NativeChatSettingsButton.tsx`): a `Settings` (gear) icon button, named "Chat settings", opens a menu: label "Text size ‹n› px", **Increase font size**, **Decrease font size**, **Reset** (with Orca's `zoom.in`, `zoom.out`, `zoom.reset` shortcuts shown), then "Width" radio items (Comfortable, Wide, Full), then Reset chat appearance. The menu keeps open while stepping (Orca `keepOpenAndStep`). Shown in the Chat view only; in the Terminal view the button is absent. Menu item targets are 32 px high on a mouse and 44 px on touch. A text size change is announced by the menu label's live text ("Text size 14 px", `aria-live="polite"` on that span), so a screen reader hears the value.

Keybinding fact for the tech lead: Orca binds Ctrl/Cmd +, -, 0 inside a chat to text size and elsewhere to UI zoom (`app-shell/chrome/zoom-dispatch`); we copy that routing, so Electron's own zoom accelerators must be disabled.

## 3. Auto-continue at a usage-limit reset (CP-75, Q-082 B)
- **Where:** Settings → Chat → Behavior, row id `chat-usage-limit-auto-continue` (Orca's `NATIVE_CHAT_USAGE_LIMIT_CONTINUE_SETTING_SECTION_ID`).
- **Row:** `SearchableSetting` with title, description and a `Switch`. Default **On**.
  - Title: "Continue chats automatically when a usage limit resets" (Orca).
  - Description: "Command Center sends "Continue where you left off. Retry with the same models you were using, including for subagents." when the limit resets. Applies to all chats with a known reset time. Messages you paused stay paused." (Orca's sentence with "Orca" replaced; the last sentence is our delta from CP-75 AC 4.)
  - Switch accessible name: "Continue chats automatically when a usage limit resets" (the visible title; Orca's own label "Toggle continuing…" is dropped so the name matches the visible text, WCAG 2.5.3).
  - Dropped from Orca: "Always on while Switch accounts automatically is on" and the "Update Orca on ‹host›" lines (no automatic switching, no remote hosts).
- **From the usage-limit card** (Orca `NativeChatUsageLimitActions.tsx`): the card's "More actions" menu (`MoreHorizontal`, named "More actions") holds **Auto-continue settings…** (opens this row: Settings opens on the Chat pane, scrolls the row into view, highlights it for 2 s with Orca's `settings-target-highlight`, and moves focus to the switch) and **Don't auto-continue** / **Don't continue at ‹time›** per CP-75 AC 2. Status line states, in order: "Reset time unknown."; "You can continue at ‹time›. Command Center will continue this chat at ‹time›."; with the setting off or cancelled: "You can continue at ‹time›. Command Center won't continue this chat automatically."; cancelled chip "Won't continue automatically". The status line is a live region that announces once when it changes (`aria-live="polite"`).
- **States:** off (card shows only "You can continue at ‹time›."), cancelled for this chat, scheduled, sent (the card fades and says so once, CP-74 AC 2), archived project's session (never auto-continues, no countdown line).

## 4. Dictation (CP-46, Q-085 A, Q-091 A)
- **Where:** Settings → Voice. Rows (Orca `settings/voice/`, titles verbatim, "Orca" removed):
  1. **Dictation**: Mode (**Auto**, **Hold**, **Toggle**), Shortcut with **Change**, explanatory line "Talk while you hold ‹shortcut›." in Hold, "Press ‹shortcut› in any pane." in Toggle.
  2. **Input**: Microphone (device select, **Allow access** when permission is missing, **Test** panel `VoiceMicrophoneTestPanel`). Anything that moves with the voice level must also have a text state ("‹model› is listening…").
  3. **Speech model**: the local model list with size, quality note, **Download** with progress (`role="progressbar"`, cancellable), "Connected"/"Set up" state; Language (**Auto-detect** or a language); **Stop after silence** (Always, Never, or seconds); **Keep model loaded**; **Use GPU**.
  4. **OpenAI-compatible service** (the second source): row with **Set up** / **Connected** / **Edit**; the key dialog (`OpenAiTranscriptionKeyDialog`) is a `Dialog size="form"`; toasts "OpenAI API key saved" and the two failure strings; key is never shown after saving (`type="password"`, "Replace key").
  - Source default: local (Q-091 A). With no model downloaded and no service, the composer mic offers set-up (CP-46 AC 3) through Orca's `DictationSetupPill` (its words, copied), which leads to this section.
  - **Not taken (needs the product owner, CR-V2-13):** Orca's **voice cleanup** (rewrites the transcript through a model, with a consent dialog), **vocabulary** and **words** rows, and "advanced" PTY/GPU diagnostics. CP-46 lists the speech back end, model download, OpenAI client and key store only; cleanup would send text to a model, which CP-46 AC 4's "no audio leaves the computer" does not cover.
- **In the composer** (Orca `composer/controls/NativeChatDictationButton.tsx`, `dictation/DictationIndicator.tsx`, `DictationSetupPill.tsx`, `DictationPillFailure.tsx`): ghost icon button `Mic`, tooltip and `aria-label` "Start dictation"; while recording `Square` icon, `secondary` variant, label "Stop dictation", and Orca's indicator pill. The pill must carry a text state ("Listening…" or Orca's own word) in a `role="status"` region, so recording is not shown by icon or animation alone (F-145; check the pill's markup when copying, I did not read its ARIA). 44 px on touch (`pointer-coarse:size-11`, Orca's own).
- **Keyboard (F-145):** in Hold mode Orca's button has no click handler, so a keyboard user cannot start it from the button. Our copy adds: Space or Enter keydown starts, keyup stops (ignore auto-repeat). Mode Toggle or the shortcut also work.
- **Reduced motion:** the level meter updates without animation; the recording pulse is a static filled dot.

## 5. Switch account (CP-76, Q-083 B)
- **Where:** only on the usage-limit card (Orca `NativeChatUsageLimitActions.tsx`), next to the status line. Not in Settings, not in the session menu (CP-76 scope; asked of the product owner as a note in `open-items.md`).
- **Control:** `Button variant="outline" size="xs"` "Switch account" with a chevron, opening a `DropdownMenu`: one item per account, **current account first and disabled** with "Current", signed-out accounts listed with "Signed out" and disabled (CP-76 AC 3), a separator, **Add account…** (opens Settings → Accounts). Items show the account name and, under it, usage at `text-2xs text-muted-foreground`; an account that is itself out of quota shows "Out of quota until ‹time›" (Orca string "{{account}} is out of quota until {{time}}").
- **While moving:** the button shows `LoadingSpinner` and "Switching…" and is disabled; the transcript shows Orca's `NativeChatSwitchingAccountsLine` (its words), then "Moved to ‹account›" (Orca key `automaticSwitchMoved`, `role="status"`). Failure (CP-76 AC 2): Orca's message in the card, nothing else changes, the button returns.
- **Never automatic.** Orca's "Switch accounts automatically" setting and its "Switching accounts automatically" line are not copied.

## 6. Full access (CP-48, Q-079 B, Q-093 A)
- **Where:** the permission picker in the composer's option row (Orca `NativeChatPermissionModePicker.tsx`), and nowhere else: not More options, not project Context, not Settings. Not shown in general conversations (they are read-only, R-CL-41).
- **Picker:** a ghost `xs` button named "Permissions ‹mode›" (Orca `pillAccessibleName`) with the mode icon (`Hand`, `FilePenLine`, `ShieldCheck`, `ShieldAlert` in Orca's `native-chat-permission-mode-labels.ts`) and chevron; menu is a `DropdownMenuRadioGroup` named "Permissions" with five items in Orca's order, each with a description line: **Ask** "Asks before edits or commands it isn't already allowed to make"; **Accept edits** "Approves file edits and file commands; asks for the rest"; **Auto** "Reviews approval requests for you" (our word Auto stays, Orca's "Approve for me" is not used); **Plan**; **Full access** "Never asks before edits or commands". The menu is `w-72 max-w-(--radix-dropdown-menu-content-available-width)`.
- **Full access look:** when it is the current mode the trigger's label, icon and a leading `ShieldAlert` use `text-status-warning-text` (5.2:1 light, 9.4:1 dark), and the icon changes (not colour alone). The tooltip adds "Claude won't ask before editing files or running commands in this session." A session that starts never uses Full access (CP-48 AC 4).
- **Confirmation:** none (DQ-023 = A, Juan 2026-12-13).
- **Timing:** picking Full access applies from the next action; a permission card already open stays and can still be answered. Whether Orca writes a transcript line for a mode change was not checked; copy whatever it does.
