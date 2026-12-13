# Transcript: partial and missing features (CP-01 to CP-30)

Every item: **match Orca** at the path given (behaviour, layout, states, copy, accessibility), with only the deltas listed. Paths are under Orca's `src/renderer/src/components/native-chat/`. Orca copy is used for new strings with "Orca" replaced by "Command Center" or dropped and "the agent" by "Claude"; settled strings stay (Q-089 A). Look: Orca's (Q-077 C). Every item is required for the v2 release (Q-087 A); Must, Should and Could are build order. Status and cost: `inventory.md`.

Common deltas for every row:
- Rows come from Orca's transcript model, fed by our helper's stream through the one adapter (Q-076 A); the helper passes what each row needs.
- An archived project's session shows every row read-only: actions that change the conversation (Rewind, Fork, Reply, Copy to box) are absent; Copy and open actions stay (sessions.md rule 22).
- The terminal view shows none of this; switching back to chat shows it (flows/switch-view.md).
- Reduced motion: Orca's fades and paced reveal are off; text appears at once.

### CP-01 · Long messages fold · Should · S
- Match Orca: `messages/rows/NativeChatUserMessageFold.tsx`, `NativeChatUserMessageRow.tsx` (fold height, Show more / Show less, image-only prompts).
- Deltas: none.
- AC 1. Given Juan sent a message taller than Orca's fold height, when it shows in the transcript, then it is folded with Show more, and Show more opens the whole text.
- AC 2. Given a short message, then no Show more shows.
- AC 3. Given a folded message and Find matches text inside it, then the message opens while the match is shown (CP-62).
- Edge: a 100,000-character message folds and opens without the page freezing (session-view.md Overflow).

### CP-02 · Math in replies · Should · S
- Match Orca: `markdown/NativeChatMarkdown.tsx` (remark-math, rehype-katex; `use-kept-math-selection`).
- Deltas: headings stay one level below the page (ours: Claude's `h1` is drawn as `h2`).
- AC 1. Given Claude writes `$$x^2$$`, then it shows as typeset math. AC 2. Given text with a lone `$` price, then it shows as text, not math.

### CP-03 · Paced streaming · Must · S
- Match Orca: `markdown/NativeChatPacedMarkdown.tsx`.
- AC 1. Given Claude is streaming, then new words reveal smoothly and words already shown never move or redraw.
- AC 2. Given reduced motion is on, then text appears as it arrives, with no reveal.
- AC 3. Given the turn ends, then the whole final text shows at once; no text is held back after the turn ends.

### CP-04 · Code blocks: highlighting and wrap · Must · M
- Match Orca: `markdown/code/NativeChatCodeBlock.tsx`, `NativeChatHighlightedCode.tsx`, `code-fence-language-label.ts`.
- Deltas: none (Orca's tokens, light and dark).
- AC 1. Given a fenced block with a language, then it is highlighted, labelled with the language and has Copy code and Wrap lines.
- AC 2. When Juan presses Copy code, then the code (without the label) is on the clipboard and the button says "Copied" inline; no toast.
- AC 3. Given an unknown language, then the block shows as plain text and is still copyable; nothing fails.
- Edge: highlighting never changes the text, so copy matches what shows.

### CP-05 · HTML preview of a code block · Should · M
- Match Orca: `markdown/code/NativeChatHtmlPreview.tsx` (inert: no scripts, opaque origin, no network; View code / Preview).
- AC 1. Given a full HTML page in a code block, then Preview shows it rendered and View code shows the source.
- AC 2. Given the page has a script or loads a remote file, then neither runs nor loads.

### CP-06 · Images in replies · Should · M (Q-084 A)
- Match Orca: `media/images/NativeChatMarkdownImage.tsx`, `NativeChatRemoteImageGate.tsx`, `NativeChatDeferredMarkdownImage.tsx`, `transcript-image-source.tsx`.
- Deltas: replaces our "alt text only" rule in `ChatItems.tsx`. A local image resolves inside the session's folder (project or conversations folder); main checks the real file type (Orca's rule).
- AC 1. Given Claude's reply names a local image in the folder, then it shows as a tile that opens the viewer (CP-70).
- AC 2. Given a remote image, then it does not load until Juan allows it through Orca's gate.
- AC 3. Given a path that is not an image, then nothing is read and the alt text shows.
- Edge: hundreds of images in one reply load only near the viewport.

### CP-07 · Inline visuals · Could · L
- Match Orca: `media/visuals/` (directive in `src/shared/native-chat/visuals/`, sandboxed frame, reserved height, Open in new tab, guest theme).
- Deltas: "Open in Orca browser" becomes the system browser (no Orca browser, CP-100).
- AC 1. Given Claude writes a visual directive with an HTML file in the folder, then the visual renders in a frame in the reply and its source is a click away.
- AC 2. Given the file is missing, too large or not an image where one is needed, then Orca's message for that case shows (`visualImageNotFound`, `visualImageTooLarge`, …).

### CP-08 · Row actions: Copy message, Scroll to top · Must · S
- Match Orca: `messages/actions/NativeChatAgentControls.tsx`, `NativeChatCopyButton.tsx`, `messages/rows/NativeChatMessageTimestamp.tsx`.
- Deltas: time shows on hover or focus (Orca) instead of always (ours); on touch it stays shown. Clipboard through our Electron bridge.
- AC 1. When Juan hovers or focuses a reply, then time, Copy message and Scroll this message to top show; nothing in the row shifts.
- AC 2. When Juan presses Copy message, then the reply's markdown is copied and "Copied" shows inline.
- AC 3. Given an image-only message, then Copy message is absent.

### CP-09 · Reply to a message · Should · M
- Match Orca: `messages/actions/NativeChatReplyAction.tsx`, `composer/reply/NativeChatReplyStrip.tsx`, `NativeChatReplyQuoteChip.tsx`.
- AC 1. When Juan presses Reply on a message, then "Replying to …" shows at the top of the message box and the next send carries the quote.
- AC 2. When Juan presses Cancel reply, then the strip goes and "Reply cancelled" is announced; the typed text stays.
- AC 3. Given the quoted message is gone (rewound), then the sent message says "Message unavailable" for the quote.

### CP-10 · Rewind to here · Should · L (Q-081 C, Q-092 A)
- Match Orca: `messages/actions/NativeChatRewindAction.tsx`, `NativeChatRewindDialog.tsx`, `rewind.*` copy, and Orca's Git checkpoints `src/main/native-chat/checkpoints/` (a snapshot per turn, restore, clean-up).
- Deltas: none beyond the word substitutions; Orca's Git messages show as Orca wrote them ("This folder is not a Git repository.", "Git is busy in this workspace (.git/index.lock is held)…", "Another chat is active in this workspace. Stop it first to rewind files."). This is the one place the chat shows Git (reverses "no Git details on project surfaces" for this feature, Q-081 C). Another session working in the same folder (a task session and a project session share it) counts as "another chat". A task's status does not change because of a rewind.
- Where snapshots live (Q-092 A, Juan): as hidden refs inside the project's own Git repository, Orca's way, with the namespace named for Command Center instead of `refs/orca/checkpoints/`, and Orca's clean-up. This is the first time Command Center writes into a project's repository; it writes only those refs and their objects.
- Needs: Git installed on the computer and the folder a Git repository. Otherwise: Rewind to here still works for the chat; "Also rewind workspace files" is unavailable with Orca's reason ("This folder is not a Git repository.", or the snapshot-not-saved reason when Git is missing), and no snapshot is taken for that folder. Command Center never runs `git init` or installs Git.
- AC 1. Given Claude is idle, when Juan picks Rewind to here on one of his messages and confirms, then that message and everything after it leave the transcript and the message is back in the box to edit.
- AC 2. Given "Also rewind workspace files" is ticked, then the files return to the turn's snapshot, agent and manual edits alike; the button reads "Rewind chat & files".
- AC 3. Given Claude is working, then Rewind is disabled with "Available when chat is idle".
- AC 4. Given the folder is not a Git repository, or no snapshot exists for that message, then the file option is unavailable with Orca's reason and nothing is changed.
- AC 5. Given another session is working in the same folder, then the file option is refused with Orca's message; the chat-only rewind still works.
- AC 6. Given the file restore fails after the chat rewound, then "Chat was rewound, but workspace files could not be restored. File changes on disk were kept." shows.
- AC 7. Given a project folder that is not a Git repository, when Claude finishes turns there, then nothing is written to the folder and no `.git` is created.
- AC 8. Given snapshots were taken, then Juan's branches, commits, index and `git status` are unchanged, and the snapshots do not show in `git log` or the branch list.
- Edge: queued and paused messages stay where they are; a rewind never sends. Old snapshots go by Orca's clean-up rules.

### CP-11 · Fork · Should · L (Q-080 A)
- Match Orca: `messages/actions/NativeChatForkAction.tsx`, `fork/ForkMarkedName.tsx`, `messages/notices/NativeChatForkedFromRow.tsx`, `fork.*` copy, `/fork`.
- Deltas: the new chat is a **project session** of the same project (no task), or a **general conversation** when forked from one (Q-080 A); it shows in that list with "Fork ·" before its title. Its account is the source session's (TQ-029 A).
- AC 1. Given a finished reply, when Juan presses Fork from this response, then a new chat opens holding the conversation up to the end of that turn, with a "Forked from" row that opens the source.
- AC 2. Given Claude is replying, then `/fork` says "Can't fork while Claude is replying. Run /fork again when it finishes."
- AC 3. Given the fork fails, then "Claude couldn't fork this chat" and "Your chat is unchanged. Try again." show; no new chat appears in any list.
- AC 4. A fork never changes the source task's status or creates a task.

### CP-12 · Thinking · Must · M
- Match Orca: `messages/reasoning/NativeChatReasoningRow.tsx`, `NativeChatReasoningDisclosure.tsx` ("Thought", "Thought for ‹duration›", bounded height).
- Deltas: the helper must pass thinking blocks (today dropped).
- AC 1. Given Claude thought before answering, then a closed "Thought for ‹n› s" row shows; opening it shows the text.
- AC 2. Given thinking streams with the row open, then the row's height stays bounded and scrolls inside.
- AC 3. Thinking is never shown open by default.

### CP-13 · Turn status line · Must · M
- Match Orca: `conversation/turns/NativeChatWorkingStatus.tsx`, `messages/reasoning/NativeChatTurnActivityLine.tsx`, `status.*` copy.
- Deltas: C-CHAT-22 (working) and C-CHAT-3 (result line) keep their words (Q-089 A); Orca's other states are new and use Orca's words. The "Switching accounts" line is CP-76.
- AC 1. While Claude works, then "Working for ‹duration›" shows; after, "Worked for ‹duration›", "Interrupted after ‹duration›" or "Failed after ‹duration›".
- AC 2. Given the API rate-limits and retries, then "Rate limited · retrying in ‹duration› (‹n›/‹max›)" shows, and the task does not move to Waiting for you because of it.
- AC 3. Given compaction runs, then "Compacting context…" shows.

### CP-14 · Tool lines · Must · M
- Match Orca: `tools/lines/` (`NativeChatToolLine.tsx`, `NativeChatToolIcon.tsx`, `NativeChatToolFileTarget.tsx`, `NativeChatToolOutput.tsx`, `NativeChatToolAnnotations.tsx`).
- Deltas: the row's verb and target keep v1's activity wording ("Edited calc.py", R-CL-22; Q-089 A); exit code, time, Show full output and the other parts are Orca's. "Open the file" opens it with the system's default app (we have no editor).
- AC 1. Given a tool call, then its row shows icon, verb and target; a file target opens the file without opening the row.
- AC 2. When Juan opens a command's row, then exit code, time and output show; Show full output loads the rest; if that fails, "Couldn't load the full output."
- AC 3. Given a long output, then "Showing ‹shown› of ‹total›." shows and the page does not freeze.

### CP-15 · Tool runs with counts · Must · M
- Match Orca: `tools/runs/NativeChatToolRun.tsx`, `NativeChatToolRunCallCounts.tsx`, `NativeChatToolRunMembers.tsx`, `NativeChatToolRunMemberList.tsx`.
- AC 1. Given several tool calls between two messages, then they show as one run with counts; failed and interrupted calls are counted separately ("‹n› failed", "‹n› interrupted").
- AC 2. A closed run does no diff or pairing work (opens fast in a long chat).

### CP-16 · Diff cards · Must · M
- Match Orca: `tools/diffs/NativeChatDiffCard.tsx`, `NativeChatDiffCardBody.tsx`, `NativeChatDiffView.tsx`.
- AC 1. Given Claude edited a file, then the edit's row opens to a diff card with Copy diff; no invented line numbers.
- AC 2. Given a huge diff, then "Diff truncated" and "Lines not shown" mark what is cut.
- AC 3. Given a change with only a header (rename), then no empty disclosure shows.

### CP-17 · Turn diff roll-up · Must · M
- Match Orca: `tools/diffs/NativeChatTurnDiffRollup.tsx`, `turnDiff.*` copy.
- AC 1. Given a turn changed files, then after the turn "‹n› changed files" shows with Show diff per file and "Show ‹n› more".
- AC 2. Given Juan hides turn diffs (CP-30), then none show in any chat and "Command Center won't show turn diffs anymore" is said once.

### CP-18 · Claude's to-do list · Must · M (Q-086 A)
- Match Orca: `tools/tasks/NativeChatTaskList.tsx`, `NativeChatDockedTaskList.tsx`, `taskList.*` copy.
- Deltas: the list's title is "To-dos" (not "Tasks", which names board tasks; Q-086 A) and its rows never become board tasks.
- AC 1. Given Claude writes a to-do list, then it docks above the message box with "‹x› of ‹n› to-dos completed" and the full list opens on demand.
- AC 2. Given an item changes, then a line ("Started ‹item›", "Completed ‹item›") shows in the transcript.
- AC 3. Nothing on the board, Home or the sidebar changes because of a to-do.

### CP-19 · Background commands · Should · L
- Match Orca: `tools/tasks/NativeChatBackgroundTasksStatus.tsx`, `NativeChatBackgroundTaskRun.tsx`, and the Claude rows of `tools/tasks/dock/` (not its other-agent rows), `backgroundTasks.*` copy.
- AC 1. Given Claude runs a command in the background, then its row shows its state (working, monitoring, waiting, blocked, done, stopped) and its output on demand.
- AC 2. When Juan presses Stop on one, or Stop background tasks, then those stop and the turn keeps going.
- AC 3. Given a stop fails, then "The background task wasn't stopped." shows.
- Edge: a background command still running after the turn ends shows as working in the chat (Orca); the task's status still follows sessions.md rules 5 to 7 unchanged, so a finished turn moves it to In review while the command runs.

### CP-20 · Subagents · Should · L
- Match Orca: `subagents/` (strip with state counts, sheet at 80% of the pane, view bar, Result or Failed, Stop), `src/main/claude/subagents/`.
- Deltas: the helper must pass subagent messages (today dropped). Subagent permission requests stay cards in the dock (sessions.md rule 11, unchanged).
- AC 1. Given Claude starts a subagent, then the strip shows it with its state; opening it shows its own transcript in the sheet.
- AC 2. When Juan presses Stop on the subagent, then only it stops.
- AC 3. When the sheet closes, focus returns to what opened it.

### CP-21 · Compaction row · Should · S
- Match Orca: `messages/notices/NativeChatCompactionRow.tsx`, `NativeChatCompactionNotice.tsx`.
- AC 1. Given the conversation was compacted, then "Context compacted" (or "Context compacted while idle") shows at that point with the sizes when known.

### CP-22 · Context cleared · Should · S
- Match Orca: `conversation/projection/NativeChatContextClearFade.tsx`, `notices.*` "Context cleared".
- Deltas: for a task session, the task follows the new conversation (sessions.md rule 2, now also in the chat; Q-088 A).
- AC 1. When Juan sends `/clear`, then the transcript fades out, "Context cleared" shows and nothing in the faded part takes input during the fade.

### CP-23 · Notice rows · Must · S
- Match Orca: `messages/notices/NativeChatNoticeRow.tsx` (Details, Copy error, Dismiss), `notices.*`.
- Deltas: our C-CHAT-5 to C-CHAT-11 words stay where they already exist (Juan settled them); the row gains Orca's Copy error and Details.
- AC 1. Given an error row, then Copy error copies the full error text and Details opens it.
- AC 2. Dismiss hides only that notice; it never changes the task's status.

### CP-24 · Delivery state · Must · M
- Match Orca: `messages/rows/NativeChatMessageRow.tsx` ("Sent to the agent — not confirmed", "Message not sent", Edit, Dismiss).
- Deltas: extends our C-CHAT-29 to every message, not only paused ones.
- AC 1. Given the helper took the message but Claude has not confirmed it, then "Sent to Claude — not confirmed" shows under it.
- AC 2. Given it was not sent, then "Message not sent" with Edit (back to the box) and Dismiss shows.

### CP-25 · Mode applies to the next message · Should · S
- Match Orca: `messages/notices/NativeChatPermissionNextMessageRow.tsx`, `composer.permissionAppliesNextMessage`.
- Deltas: **conflict** with T16.06 ("mode changes apply at once, without interrupting the turn"). Follow Orca only where the SDK cannot apply the change mid-turn; otherwise ours stays. *Assumed; listed in Conflicts for the tech lead.*
- AC 1. Given a mode change cannot apply to the running turn, then "‹saved› applies to your next message; currently using ‹active›" shows.

### CP-26 · Auto mode denial · Should · S
- Match Orca: `messages/notices/NativeChatAutoReviewDenialRow.tsx`.
- AC 1. Given Auto refused an action, then the row says what was refused and lets Juan approve one retry from this chat.

### CP-27 · File links and cards · Should · M
- Match Orca: `files/NativeChatFileCard.tsx`, `links/actions/`, `fileLinks.*`.
- Deltas: opens with the system's default app or reveals in Explorer or Finder (R-OS-23); no Orca editor or browser.
- AC 1. Given Claude names a file path in the folder, then it is a link that opens the file.
- AC 2. Given the file does not exist, then "File not found: ‹path›" shows and nothing opens.
- AC 3. A path outside the session's folder is never opened by a click.

### CP-28 · Web link preview · Could · M
- Match Orca: `links/previews/NativeChatLinkPeek.tsx`, `NativeChatWebLinkPeek.tsx`, `src/main/link-preview/`.
- AC 1. When Juan hovers or focuses a web link, then the page's title, description and image show. AC 2. Given the fetch fails, then nothing shows and the link still works.
- Note: the fetch goes from the app to the linked site; nothing about Juan is sent.

### CP-30 · Hide a card kind · Could · M
- Match Orca: `messages/disclosure/NativeChatCardHideButton.tsx`, `native-chat-card-kind-hidden-toast.tsx` (10 s toast with a Settings link).
- Deltas: the setting lives in Settings → Claude (our Settings).
- AC 1. When Juan presses Hide on a card kind, then that kind hides in every chat and a toast says where to turn it back on.
