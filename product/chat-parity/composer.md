# Message box: partial and missing features (CP-39 to CP-55)

Same rules as `transcript.md`. Paths under `native-chat/`. The editor is Tiptap 3 with Orca's composer (Q-078 A). Rules of ours that stay: Enter sends, Shift+Enter adds a line; queued and paused messages (`../v2/screens/session-view.md`); disabled reasons C-CHAT-15, C-CHAT-16, C-CHAT-17, C-SES-11; the archived project's box is disabled; drafts survive closing the page in the same app run.

### CP-39 · Rich editor · Must · L
- Match Orca: `composer/editor/NativeChatPromptEditor.tsx`, `NativeChatComposerField.tsx`, `composer/editor/markdown/` (code language picker), placeholder "Ask anything, @ to mention files, / for commands".
- AC 1. Given Juan types markdown (a code fence), then it shows formatted in the box and is sent as the markdown he typed.
- AC 2. Given a code block in the box, when Juan picks a language, then the fence is rewritten with it.
- AC 3. Pasting rich text from another app pastes text, never HTML or images unless an image was copied (CP-43).

### CP-40 · `@` file mentions · Must · M
- Match Orca: `composer/pickers/NativeChatComposerMenus.tsx`, `NativeChatAutocompleteMenus.tsx`, `NativeChatPickerParts.tsx`, `composer/editor/NativeChatFileReferencePill.tsx`; copy "Loading files...", "No matching files", "Couldn't load files".
- Deltas: files come from the session's folder only; general conversations list the conversations folder. No bots, agents or chats in the list (CP-90, CP-95).
- AC 1. When Juan types `@` and letters, then matching files in the folder list; Enter or a click makes a "File: ‹name›" pill.
- AC 2. Given the folder is missing, then "Couldn't load files" shows and the box still works.

### CP-41 · `/` commands · Must · L
- Match Orca: `composer/pickers/`, `src/main/claude/command-catalog/` (`claude-slash-command-catalog.ts`, `claude-at-rest-commands.ts`, `claude-command-folder-scan.ts`), `slashCommandDescriptions.*` for Claude's commands.
- Deltas: the catalog comes from the SDK's `supportedCommands` and the folder's `.claude/commands`, as Orca's probe does. Commands that act on the chat follow their own item: `/clear` (CP-22), `/compact` (CP-21), `/fork` (CP-11), `/btw` (CP-52), `/goal` (CP-51), `/mcp` (CP-79), `/usage` (CP-77), `/resume` (CP-86), `/model` and effort (CP-50), `/context` (CP-53). "… in Terminal" commands switch to the terminal view (flows/switch-view.md) and run there.
- AC 1. When Juan types `/` at the start of the box, then the Commands group lists with descriptions, filtered as he types.
- AC 2. Given a command with attachments in the box, then "Remove attachments before using a chat-session command." shows and nothing is sent.
- AC 3. Given an archived project's session, then no menu opens (box disabled).

### CP-42 · Skills · Should · M
- Match Orca: `composer/editor/NativeChatSkillPill.tsx`, skills groups in `composer/pickers/`, `src/main/claude/structured/mcp-skills/`; copy "Skills", "Project", "Personal", "Built-in", "Plugin", "Loading skills...", "Couldn't load skills", Retry.
- AC 1. Given skills exist, then they list in the `/` menu under Skills with their scope, and a pick makes a "Skill: ‹name›" pill.
- AC 2. Given a skill and a command share a name, then "Also a skill name - agent decides" shows on the row.

### CP-43 · Attach files · Must · L
- Match Orca: `attachments/` (chips, intake, conversion worker), `composer/controls/NativeChatAttachButton.tsx`, `files/NativeChatUploadProgressRing.tsx`, `attachments/chips/NativeChatImageAttachmentPreview.tsx`; limits and messages from `composer.*` ("Attach ‹n› or fewer files at a time.", "Converting ‹name› to JPEG…", "Send waits while ‹name› converts to JPEG.", "Couldn't attach ‹files›.").
- Deltas: no upload: files are local; Orca's remote and worktree messages (`localAttachmentUnsupported`, `worktreeNotReady`, `workspaceAttachmentMismatch`) are not used.
- AC 1. When Juan presses +, drops files on the chat, or pastes an image, then each shows as a chip (images numbered "Image #‹n›") and is sent with the message.
- AC 2. Given an image Claude cannot take (format), then it converts to JPEG first and Send waits; if conversion fails, it attaches as a file with Orca's message.
- AC 3. Given more files than Orca's limit, then none beyond the limit attach and the limit message shows.
- AC 4. Given a queued message with images, then the queued row shows the image count (`queue/NativeChatQueuedMessageImageCount.tsx`).

### CP-44 · Pasted text pill · Should · M
- Match Orca: `composer/editor/native-chat-pasted-text-state.ts`, `native-chat-pasted-text-history.ts`; "Pasted text", "Saving pasted text…", the 256 KB per message limit message.
- AC 1. Given Juan pastes a long text, then it becomes a "Pasted text" pill that opens in the text preview (CP-72).
- AC 2. Given the message would pass 256 KB, then the paste is refused with Orca's message and nothing is lost from the box.

### CP-45 · Prompt suggestion · Should · M
- Match Orca: `composer/editor/NativeChatPromptSuggestionBadge.tsx`, `native-chat-prompt-suggestion-accept.ts`, `src/main/claude/structured/claude-prompt-suggestion-*.ts`.
- AC 1. Given Claude offers a next-prompt suggestion and the box is empty, then it shows as ghost text with a clickable Tab key; Tab accepts it into the box (not sent).
- AC 2. Typing anything hides it.

### CP-46 · Dictation · Could · L (Q-085 A, Q-091 A)
- Match Orca: `composer/controls/NativeChatDictationButton.tsx` (tap toggles, hold mode records while pressed; "Start dictation", "Stop dictation"), `src/renderer/src/components/dictation/`, `src/main/speech/`.
- Match also Orca's speech back end: `src/main/speech/` (model catalog, download and cache, `transcribe-cpp` local decoding, OpenAI-compatible transcription client and key store, voice activity model) and its Settings.
- Deltas: both sources, as Orca offers them, chosen in Settings, local by default (Q-091 A). The cloud source needs Juan's own key and sends audio only when he chose it. Model download sizes and progress as Orca shows them.
- AC 1. When Juan taps the mic, then dictation starts and the words go into the box at the caret; tapping again stops. In hold mode it records while pressed.
- AC 2. Nothing is sent by dictation itself.
- AC 3. Given no speech model is downloaded and no service is set, then the mic offers Orca's set-up instead of recording.
- AC 4. Given the local source, then no audio leaves the computer.

### CP-47 · Primary button and hints · Must · S
- Match Orca: `composer/controls/NativeChatComposerPrimaryButton.tsx`, `NativeChatComposerActions.tsx` (Send, Stop, Steer; "‹key› to queue", "‹key› to steer", "‹key› to interrupt & send").
- Deltas: "Queue message" (C-CHAT-14) keeps its words (Q-089 A); Steer and Interrupt are CP-59 and CP-60. Keys follow Orca's defaults unless they clash with ours (Ctrl+K command bar, Ctrl+] and Ctrl+[ areas), which win.
- AC 1. While Claude works, then the round button is Stop and the hint names the keys for queue and steer.

### CP-48 · Permission picker with descriptions and Full access · Must · S (Q-079 B, Q-093 A)
- Match Orca: `session/options/controls/NativeChatPermissionModePicker.tsx`, `PermissionChoiceRadioItem.tsx` ("Ask for approval", "Accept edits", "Approve for me", descriptions inline on narrow windows).
- Deltas: Ask, Accept edits, Auto, Plan and **Full access** ("Never asks before edits or commands"), Orca's order and descriptions. This reverses TQ-016 A (2026-11-18, "never skip all permissions"; Q-079 B, Juan, 2026-12-13). Auto keeps its name (settled, Q-089 A). Full access is offered only in this picker, per session (Q-093 A); not in Start in Claude's More options and not as a project default on the Context tab. General conversations stay read-only and show no picker (R-CL-41).
- AC 1. When Juan opens the picker, then each mode shows its description and Full access is listed.
- AC 2. Given Juan picks Full access, then Claude runs that session's next actions without asking and no permission card appears for it.
- AC 3. Given a general conversation, then no Full access (and no picker) shows.
- AC 4. Full access is never the mode a new session starts in.

### CP-49 · Plan chip · Should · S
- Match Orca: `composer/controls/NativeChatComposerPlanChip.tsx` ("Plan", "Exit plan mode").
- AC 1. Given the session is in Plan mode, then a Plan chip shows on the box; Exit plan mode returns to the project's default mode.

### CP-50 · Model, effort, Fast, Thinking · Must · M
- Match Orca: `session/options/controls/NativeChatModelCombobox.tsx`, `NativeChatEffortControl.tsx`, `NativeChatEffortSlider.tsx`, `NativeChatSessionSpeedButton.tsx`, `NativeChatSessionOptionRows.tsx`, `NativeChatSessionOptionWriteGroup.tsx`, `NativeChatModelCliUpdatePrompt.tsx`.
- Deltas: the model list is the account's (E21: the session's bound account; "Sign in to see the models you can use." when it is signed out).
- AC 1. When Juan opens Model and effort, then models are searchable and effort shows the current model's levels only.
- AC 2. Given a write fails, then "Could not update option" shows and the old value stays.
- AC 3. Given a model the installed Claude Code does not know, then Orca's update prompt shows.

### CP-51 · Goal mode · Should · L
- Match Orca: `session/goals/NativeChatThreadGoalBanner.tsx`, `composer/controls/NativeChatComposerGoalChip.tsx`, `src/main/claude/claude-goal-journaling.ts`, `goal.*` copy.
- AC 1. When Juan sends `/goal ‹text›`, then the goal banner shows "Pursuing goal" with Pause, Clear and the checks count.
- AC 2. Given attachments in the box, then "Remove attachments before setting a goal." shows.
- AC 3. While Claude pursues a goal, the task's status follows sessions.md rules 5 to 7 unchanged.

### CP-52 · Side chat (`/btw`) · Should · L (Q-080 A)
- Match Orca: `composer/editor/NativeChatSideChatPill.tsx`, `native-chat-side-chat-node.ts`, `sideChat.*` copy.
- Deltas: the side chat is a fork (CP-11 rules): a project session or general conversation, never a task.
- AC 1. Given Claude has replied once and is idle, when Juan sends `/btw ‹question›`, then a side chat opens beside with the question.
- AC 2. Given Claude is replying, then "Available when this reply finishes." AC 3. Given attachments, then "Side chats take text only. Remove attachments, then send it again."

### CP-53 · Context ring · Must · M
- Match Orca: `usage/NativeChatContextUsageRing.tsx`, `src/main/claude/context-usage/`, `contextUsage.*` and `context.*` copy.
- AC 1. Given Claude has replied, then the ring shows the percent used and its card says "Context ‹used› / ‹window› tokens (‹n›%), estimated from the last response."
- AC 2. Before the first reply, then "Context usage is not known yet. It becomes available after the agent next responds." (with "Claude").

### CP-54 · Draft not saved mark · Should · S
- Match Orca: `drafts/NativeChatComposerDraftNotSavedIcon.tsx` ("This draft couldn't be saved yet. Command Center keeps trying.").
- AC 1. Given saving the draft fails, then the mark shows until a save succeeds; the text stays in the box.

### CP-55 · Composer notices · Should · S
- Match Orca: `composer/controls/NativeChatComposerNotices.tsx` (errors first, one live region kept mounted).
- AC 1. Given two notices, then the error shows first and the live region announces the first notice once.
