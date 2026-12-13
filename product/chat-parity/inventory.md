# Orca chat features and where we stand

Orca main 521097c8. Paths are under `src/renderer/src/components/native-chat/` unless they start with `src/`. "Ours" is checked against `command-center/src/features/session/`, `features/claude/`, `src/ds/`, `shared/chat.ts`, `server/claude/sdk/normalize.ts` (v2 at 21cee939) and `product/v2/`.

**Ours:** Have · Partial · Missing · Out (depends on something left out or on a settled decision; not in parity). Checked again after Juan's answers of 2026-12-13: none of them moves an Out item in. Q-081 C allows Git only for Rewind, so the branch footer (CP-56), pull-request and CI lines (CP-98) and GitHub previews (CP-29) stay Out; Q-076 A brings Orca's plumbing, not its other areas, so bots, automations, Slack, connectors, other agents, orchestration, remote hosts, panes, devices, memory and Orca's browser stay Out.
**Needs** (Orca stack the copy brings; see `stack.md`): ST zustand store · IPC Electron main through `window.api` · UI shadcn/Radix + lucide · TT Tiptap editor · SH Shiki · KX KaTeX · DF `@pierre/diffs` and `diff` · VR @tanstack/react-virtual · TM Orca's transcript model (`src/shared/native-chat/transcript`, `input`, `tools`) · I18 `t()` · SDK an Agent SDK call our helper does not make yet (our SDK 0.3.318 has it) · SP Orca's speech back end. Every line needs UI and I18; they are listed only where they are the main cost.
**Cost** (adaptation, ours): S a small ticket · M one ticket · L several tickets.

## Transcript
| ID | Feature | Orca path | Ours | Needs | Cost |
| --- | --- | --- | --- | --- | --- |
| CP-01 | Juan's message in a bubble; long ones fold with Show more | `messages/rows/NativeChatUserBubble.tsx`, `NativeChatUserMessageFold.tsx`, `NativeChatUserMessageRow.tsx` | Partial: bubble, no fold | UI | S |
| CP-02 | Claude's reply as markdown: GFM, math, headings, tables | `markdown/NativeChatMarkdown.tsx` | Partial: GFM, no math | KX | S |
| CP-03 | Paced streaming: text reveals smoothly, words already shown stay put | `markdown/NativeChatPacedMarkdown.tsx` | Missing (text jumps in as deltas arrive) | TM | S |
| CP-04 | Code block: highlighting, language label, Copy code, Wrap lines | `markdown/code/NativeChatCodeBlock.tsx`, `NativeChatHighlightedCode.tsx` | Partial: Copy, no highlighting or wrap toggle | SH | M |
| CP-05 | HTML code block preview, inert (no scripts, no network), View code / Preview | `markdown/code/NativeChatHtmlPreview.tsx` | Missing | UI | M |
| CP-06 | Images in replies: local shown, remote behind a gate, loaded near the viewport | `media/images/NativeChatMarkdownImage.tsx`, `NativeChatRemoteImageGate.tsx`, `NativeChatDeferredMarkdownImage.tsx` | Missing (we show alt text; Q-084 A: Orca's way) | IPC | M |
| CP-07 | Inline visuals: an HTML visual Claude writes, drawn in a sandboxed frame, source a click away | `media/visuals/` | Missing | IPC, TM | L |
| CP-08 | Row actions on hover or focus: time, Copy message, Scroll this message to top | `messages/actions/NativeChatAgentControls.tsx`, `NativeChatCopyButton.tsx`, `messages/rows/NativeChatMessageTimestamp.tsx` | Partial: time always shown, no Copy or Scroll to top | IPC (clipboard) | S |
| CP-09 | Reply to a message: "Replying to …" strip, quote chip, "Replied to …" on the sent message | `messages/actions/NativeChatReplyAction.tsx`, `composer/reply/` | Missing | TT, TM | M |
| CP-10 | Rewind to here: drop a message and all after it, message back in the box; optional "Also rewind workspace files" | `messages/actions/NativeChatRewindAction.tsx`, `NativeChatRewindDialog.tsx` | Missing (Q-081 C: Orca's Git checkpoints; Q-092) | SDK (`resumeSessionAt`), Git checkpoints `src/main/native-chat/checkpoints/` | L |
| CP-11 | Fork from this response, `/fork`, "Fork ·" name mark, "Forked from" row | `messages/actions/NativeChatForkAction.tsx`, `fork/ForkMarkedName.tsx`, `messages/notices/NativeChatForkedFromRow.tsx` | Missing (Q-080 A: separate session) | SDK (`forkSession`), ST | L |
| CP-12 | Thinking as a "Thought for ‹n› s" row, opens to the text, height bounded | `messages/reasoning/NativeChatReasoningRow.tsx`, `NativeChatReasoningDisclosure.tsx` | Missing (`product/v2` says "on demand"; never built) | TM | M |
| CP-13 | Turn status line: Working for / Worked for / Interrupted after / Failed after; Compacting context…; Rate limited · retrying in … | `conversation/turns/NativeChatWorkingStatus.tsx`, `messages/reasoning/NativeChatTurnActivityLine.tsx` | Partial: working line and "Worked for" | TM | M |
| CP-14 | Tool line: icon, verb, file target that opens the file, exit code and time, Show full output | `tools/lines/` | Partial: verb and target as text | TM, IPC | M |
| CP-15 | Tool runs grouped with call counts, failed and interrupted counts | `tools/runs/NativeChatToolRun.tsx`, `NativeChatToolRunCallCounts.tsx`, `NativeChatToolRunMembers.tsx` | Partial: grouped, no counts | TM | M |
| CP-16 | Diff card for each edit in the transcript, Copy diff, "Diff truncated" | `tools/diffs/NativeChatDiffCard.tsx`, `NativeChatDiffCardBody.tsx`, `NativeChatDiffView.tsx` | Missing (diff only on a permission card) | DF | M |
| CP-17 | Turn diff roll-up: "‹n› changed files", Show diff per file, Show ‹n› more | `tools/diffs/NativeChatTurnDiffRollup.tsx` | Missing | DF, TM | M |
| CP-18 | Claude's to-do list (TodoWrite) docked, "‹x› of ‹n› tasks completed", change lines in the transcript | `tools/tasks/NativeChatTaskList.tsx`, `NativeChatDockedTaskList.tsx` | Missing (Q-086 A: "To-dos") | TM | M |
| CP-19 | Background commands and monitors: status, output, Stop one or all | `tools/tasks/NativeChatBackgroundTasksStatus.tsx`, `NativeChatBackgroundTaskRun.tsx`, `tools/tasks/dock/` (Claude rows only) | Missing | SDK, TM, ST | L |
| CP-20 | Subagents: strip with state counts, sheet with the subagent's own transcript, Result or Failed, Stop | `subagents/`, `src/main/claude/subagents/` | Missing (helper drops subagent messages) | TM, ST | L |
| CP-21 | Compaction row "Context compacted" with sizes | `messages/notices/NativeChatCompactionRow.tsx`, `NativeChatCompactionNotice.tsx` | Missing | TM | S |
| CP-22 | `/clear`: transcript fades, "Context cleared" row | `conversation/projection/NativeChatContextClearFade.tsx`, `messages/notices/` | Missing | TM | S |
| CP-23 | Error and notice rows with Copy error, Details, Dismiss | `messages/notices/NativeChatNoticeRow.tsx` | Partial: text only | UI | S |
| CP-24 | Delivery state of Juan's message: "Sent to the agent — not confirmed", "Message not sent" with Edit and Dismiss | `messages/rows/NativeChatMessageRow.tsx` | Partial: on paused rows only (C-CHAT-29) | TM | M |
| CP-25 | Row "‹mode› applies to your next message; currently using ‹mode›" | `messages/notices/NativeChatPermissionNextMessageRow.tsx` | Missing (we apply at once, T16.06) | ST | S |
| CP-26 | Auto mode denial row: what Auto refused; Juan may approve a retry | `messages/notices/NativeChatAutoReviewDenialRow.tsx` | Missing | SDK | S |
| CP-27 | File links and file cards open the file; "File not found: …" | `files/NativeChatFileCard.tsx`, `links/actions/` | Missing (only http and mailto links open) | IPC | M |
| CP-28 | Web link preview on hover or focus: title, description, image | `links/previews/NativeChatLinkPeek.tsx`, `NativeChatWebLinkPeek.tsx`, `src/main/link-preview/` | Missing | IPC | M |
| CP-29 | GitHub link preview: PR and issue state | `links/previews/NativeChatGitHubLinkPeek.tsx` | Out: GitHub integration; no Git details on project surfaces | | |
| CP-30 | Hide a card kind (for example turn diffs) everywhere; toast says where to turn it back on | `messages/disclosure/NativeChatCardHideButton.tsx`, `native-chat-card-kind-hidden-toast.tsx` | Missing | ST | M |
| CP-31 | Earlier history: load on scroll, with Retry | `viewport/history/NativeChatOlderHistoryRow.tsx` | Have | | |

## Requests (cards above the message box)
| ID | Feature | Orca path | Ours | Needs | Cost |
| --- | --- | --- | --- | --- | --- |
| CP-32 | Permission card: Allow and Deny, default answer filled and focused, Details row, typing on the card starts a reply ("Or tell Claude what to do instead…"), Deny and send | `prompts/NativeChatApprovalCard.tsx`, `NativeChatApprovalActions.tsx`, `NativeChatApprovalDetail.tsx`, `NativeChatApprovalReplyFooter.tsx` | Partial: answers and note | UI | M |
| CP-33 | Answered request as one quiet line, details open under it | `prompts/NativeChatApprovalRecord.tsx`, `NativeChatResolutionReceipt.tsx` | Have (receipts) | | |
| CP-34 | Question card: steps "‹n› of ‹m›", Previous and Next, Recommended, Skip, Skip and submit, typed answer, files on an answer | `prompts/NativeChatQuestionCard.tsx` and its parts | Partial: questions, choices, Other | UI | M |
| CP-35 | Plan card: approve, "Send and keep planning", "Or tell Claude what to change…" | `prompts/NativeChatApprovalActions.tsx` | Partial | UI | S |
| CP-36 | "Trust this folder?" before Claude reads a new folder | `approval.*` copy, `prompts/NativeChatApprovalCard.tsx` | Missing | SDK | S |
| CP-37 | Sign-in requested by a tool: Open sign-in page (system browser), Decline, Sign-in finished | `prompts/NativeChatUrlRequest.tsx` | Missing | IPC, SDK | M |
| CP-38 | "Waiting for you" line in the transcript while a card waits | `prompts/NativeChatAwaitingInputRow.tsx` | Have (C-CHAT-21) | | |

## Message box (composer)
| ID | Feature | Orca path | Ours | Needs | Cost |
| --- | --- | --- | --- | --- | --- |
| CP-39 | Rich editor: markdown as you type, pills, code block language picker, placeholder "Ask anything, @ to mention files, / for commands" | `composer/editor/NativeChatPromptEditor.tsx`, `NativeChatComposerField.tsx`, `composer/editor/markdown/` | Partial: plain text box | TT | L |
| CP-40 | `@` file mentions: picker, "File: ‹name›" pills | `composer/pickers/`, `composer/editor/NativeChatFileReferencePill.tsx` | Missing | TT, IPC | M |
| CP-41 | `/` commands menu with descriptions from Claude's own catalog; commands run in the chat | `composer/pickers/NativeChatComposerMenus.tsx`, `src/main/claude/command-catalog/` | Missing | TT, SDK (`supportedCommands`) | L |
| CP-42 | Skills in the menu (Project, Personal, Built-in, Plugin) and as "Skill: ‹name›" pills | `composer/editor/NativeChatSkillPill.tsx`, `src/main/claude/structured/mcp-skills/` | Missing | TT, SDK | M |
| CP-43 | Attach files: + button, drop, paste image, numbered image chips, JPEG conversion, upload ring, limits | `attachments/`, `composer/controls/NativeChatAttachButton.tsx`, `files/NativeChatUploadProgressRing.tsx` | Missing | TT, IPC, worker | L |
| CP-44 | Large paste becomes a "Pasted text" pill; 256 KB per message | `composer/editor/native-chat-pasted-text-*.ts` | Missing | TT | M |
| CP-45 | Prompt suggestion as ghost text, Tab to accept | `composer/editor/NativeChatPromptSuggestionBadge.tsx`, `src/main/claude/structured/claude-prompt-suggestion-*.ts` | Missing | TT, SDK (`promptSuggestions`) | M |
| CP-46 | Dictation: mic button, tap or hold | `composer/controls/NativeChatDictationButton.tsx`, `src/main/speech/` | Missing (Q-085 A; Q-091) | SP | L |
| CP-47 | Round primary button: Send, Stop, Steer; hints "‹key› to queue", "‹key› to steer", "‹key› to interrupt & send" | `composer/controls/NativeChatComposerPrimaryButton.tsx` | Partial: Send, Stop, Queue message | UI | S |
| CP-48 | Permission picker with a description per mode | `session/options/controls/NativeChatPermissionModePicker.tsx` | Partial: Ask, Accept edits, Auto, Plan, no descriptions; Full access missing (Q-079 B reverses TQ-016 A) | UI | S |
| CP-49 | Plan chip with Exit plan mode | `composer/controls/NativeChatComposerPlanChip.tsx` | Partial: Plan in the mode pill | UI | S |
| CP-50 | Model combobox with search; effort; Fast mode; Thinking | `session/options/controls/` | Partial: model pill | UI, SDK (`setMaxThinkingTokens`, `applyFlagSettings`) | M |
| CP-51 | Goal mode: `/goal`, goal chip, banner with Pause, Resume, Clear, checks count | `session/goals/`, `composer/controls/NativeChatComposerGoalChip.tsx`, `src/main/claude/claude-goal-journaling.ts` | Missing | TT, TM | L |
| CP-52 | Side chat: `/btw ‹question›` asks in a fork beside the chat | `composer/editor/NativeChatSideChatPill.tsx`, `native-chat-side-chat-node.ts` | Missing (Q-080 A) | TT, SDK | L |
| CP-53 | Context ring: "Context ‹used› of ‹window› tokens, ‹n›% used", card on hover | `usage/NativeChatContextUsageRing.tsx`, `src/main/claude/context-usage/` | Missing | SDK (`getContextUsage`) | M |
| CP-54 | Draft kept per chat; "This draft couldn't be saved yet" mark | `drafts/` | Partial: kept in localStorage, no mark | | S |
| CP-55 | Notices above the box, errors first, one live region | `composer/controls/NativeChatComposerNotices.tsx` | Partial: disabled reasons | UI | S |
| CP-56 | Workspace and branch footer, branch picker | `composer/controls/NativeChatComposerWorkspace.tsx`, `NativeChatComposerBranchPicker.tsx` | Out: no branch on project surfaces (settled) | | |

## Queue
| ID | Feature | Orca path | Ours | Needs | Cost |
| --- | --- | --- | --- | --- | --- |
| CP-57 | Queued messages above the box: Edit, Delete, Show full message | `queue/` | Have (Q-071 B) | | |
| CP-58 | Paused after a stop; Send all | `queue/NativeChatQueueHeader.tsx` | Have (Q-069 C, Resume, Remove all) | | |
| CP-59 | Steer: send a message now while Claude keeps working; "Steer · waiting to be read" | `queue/NativeChatQueuedMessageSendNow.tsx`, `src/main/claude/sdk-transport/claude-agent-sdk-user-message-queue.ts` | Missing | SDK (`streamInput`) | M |
| CP-60 | Interrupt & send: stop the turn and send this message now | `queue/NativeChatQueuedMessageSendNow.tsx` | Missing | | S |
| CP-61 | Reorder queued messages by drag, or Up and Down keys | `queue/NativeChatQueuedMessageRows.tsx` | Missing | dnd-kit | M |

## Viewport
| ID | Feature | Orca path | Ours | Needs | Cost |
| --- | --- | --- | --- | --- | --- |
| CP-62 | Find in chat: matches, Previous, Next, "No results", searches folded text | `viewport/find/` | Missing | TM, VR | L |
| CP-63 | Jump to latest | `viewport/scroll/NativeChatJumpToLatest.tsx` | Have (C-CHAT-23) | | |
| CP-64 | "New" marker at the first row Juan has not seen | `viewport/new-rows/NativeChatNewRowsMarker.tsx` | Partial: "New messages" button, no marker | | S |
| CP-65 | Earlier messages load on scroll | `viewport/history/` | Have | | |
| CP-66 | Rail of Juan's messages beside the transcript, filter, jump to one | `viewport/rail/` | Missing | TM | M |
| CP-67 | Select text, "Add to chat" quotes it into the box | `selection-quotes/` | Missing | TT | M |
| CP-68 | Right-click menu on the transcript (copy, reply, fork, rewind, open) | `pane/actions/NativeChatContextMenuItems.tsx`, `use-native-chat-context-menu.tsx` | Missing | UI | M |
| CP-69 | Very long chats stay fast (rows drawn near the viewport) | `viewport/virtualization/NativeChatTranscriptItems.tsx` | Partial: older pages load on scroll; all loaded rows drawn | VR | L |

## Media
| ID | Feature | Orca path | Ours | Needs | Cost |
| --- | --- | --- | --- | --- | --- |
| CP-70 | Image thumbnails (80 px) and a gallery viewer with arrows | `media/images/NativeChatImageTile.tsx`, `media/images/gallery/` | Missing | IPC | M |
| CP-71 | Notes on an image or video: box or pin a spot, numbered notes sent with the message | `media/notes/` | Missing | IPC | L |
| CP-72 | Text and file attachment preview: Copy contents, Save file, Open in editor | `media/text/`, `media/files/` | Missing | IPC | M |
| CP-73 | Image menu: Copy image, Download | `media/images/NativeChatImageActionsMenu.tsx` | Missing | IPC | S |

## Usage and accounts
| ID | Feature | Orca path | Ours | Needs | Cost |
| --- | --- | --- | --- | --- | --- |
| CP-74 | Usage-limit card docked above the box: reset time, Show details, Copy error | `usage/NativeChatUsageLimitCard.tsx`, `NativeChatUsageLimitDock.tsx`, `NativeChatUsageLimitRowControls.tsx` | Partial: C-CHAT-7 row | E21 usage | M |
| CP-75 | Auto-continue at reset: "Orca will continue this chat at ‹time›", "Don't continue at ‹time›" | `usage/NativeChatUsageLimitActions.tsx` | Missing (Q-082 B reverses the never-sends-by-itself rule) | ST | M |
| CP-76 | Switch account on a limit; "Moved to ‹account›" divider | `messages/reasoning/NativeChatSwitchingAccountsLine.tsx`, `usage/NativeChatUsageLimitActions.tsx` | Missing (Q-083 B reverses TQ-029 A for this action) | E21 | L |
| CP-77 | `/usage`: account usage dialog for this chat's account | `usage/NativeChatAccountUsageDialog.tsx`, `NativeChatAccountUsageCard.tsx` | Missing (E21 shows usage in Settings) | E21 | M |
| CP-78 | Continue after an interruption: "Continue, and Claude first checks whether its last step finished" | `usage/NativeChatInterruptedContinue.tsx` | Missing | | S |

## MCP
| ID | Feature | Orca path | Ours | Needs | Cost |
| --- | --- | --- | --- | --- | --- |
| CP-79 | `/mcp` tray on the box's top edge: servers, state counts, Reconnect, sign in, Use ‹name› | `mcp/`, `pane/actions/NativeChatStructuredComposerTabStrips.tsx` | Missing | SDK (`mcpServerStatus`, `reconnectMcpServer`, `toggleMcpServer`) | L |
| CP-80 | MCP apps: a server's app in a sandboxed frame, asks before it runs a tool or sends | `mcp-apps/`, `src/main/claude/structured/mcp-apps/` | Missing | IPC, SDK | L |

## Session and pane
| ID | Feature | Orca path | Ours | Needs | Cost |
| --- | --- | --- | --- | --- | --- |
| CP-81 | Empty, loading and can't-load states | `host-access/NativeChatEmptyState.tsx`, `NativeChatHistoryPlaceholder.tsx`, `NativeChatLoadingCue.tsx` | Have | | |
| CP-82 | Not signed in: one line with what's wrong and the button that fixes it | `host-access/NativeChatSignInRow.tsx` | Partial (E21 Sign in again) | E21 | S |
| CP-83 | Claude Code not installed: install card in place of the box, slim strip in a chat with messages | `host-access/NativeChatInstallHero.tsx`, `NativeChatInstallStrip.tsx` | Partial (start fails with a reason) | IPC | S |
| CP-84 | Chat settings: text size, width, Reset | `appearance/NativeChatSettingsButton.tsx` | Missing | ST | S |
| CP-85 | Header menu: Copy session ID, Resume in CLI | `pane/actions/NativeChatProviderSessionIdMenuItem.tsx`, `NativeChatResumeInCliButton.tsx` | Partial (Chat ⇄ Terminal switch is our Resume in CLI) | | S |
| CP-86 | `/resume [search]` opens Session History; "Replace this chat?" | `NativeChatSurface.tsx`, `resumeCommand.*` copy | Partial (session lists) | ST | M |
| CP-87 | Automatic chat title made by Claude | `src/main/claude/conversation-naming/` | Partial (first line of the first message) | SDK | M |
| CP-88 | Split Right, Split Down | `pane/actions/NativeChatPaneMenuItems.tsx` | Out: Orca's pane layout | | |
| CP-89 | Typed-by tag and "Answered on ‹device›" | `NativeChatTypedByTag.tsx`, `prompts/NativeChatResolutionReceipt.tsx` | Out: devices and Orca accounts | | |

## Out: Orca-only areas
| ID | Feature | Orca path | Why out |
| --- | --- | --- | --- |
| CP-90 | Bots, bot cards, bot mentions, bot chats | `bot-items/`, `NativeChatBot*.tsx`, `native-chat-bot-cards.tsx`, `composer/editor/NativeChatBotMentionPill.tsx` | Orca bots |
| CP-91 | Automations and webhooks | `automation-run/`, `NativeChatWebhookCard.tsx`, `NativeChatAutomationCardDetails.tsx` | Orca automations |
| CP-92 | Slack mirror | `slack-mirror/` | Slack connector |
| CP-93 | Connector offers (Google, connectors, sign-in offers), connector asker tag | `NativeChatConnectorOfferCard.tsx`, `NativeChatGoogleOfferCard.tsx`, `NativeChatSignInOffer.tsx`, `NativeChatConnectorAskerTag.tsx` | Orca connectors |
| CP-94 | Paired servers' asks | `paired-server-asks/`, `NativeChatClientAskRequestCard.tsx` | Remote hosts |
| CP-95 | Other agents: Antigravity sign-in, harness switch | `antigravity-auth/`, `messages/notices/NativeChatHarnessSwitchedRow.tsx`, `session/options/controls/NativeChatHarnessSwitcherPopover.tsx` | Multi-agent |
| CP-96 | Orchestration: worker dock, agent mail, worker approvals, auto-close banner | `tools/tasks/dock/`, `queue/NativeChatWaitingAgentMail*.tsx`, `worker-approvals/`, `worker-lifetime/`, `messages/rows/NativeChatAgentMessage*.tsx`, `NativeChatFoldedMailCard.tsx` | Multi-agent |
| CP-97 | Host outage, SSH, WSL lines | `host-access/native-chat-host-outage-owner.tsx`, `messages/notices/NativeChatHostStatusLine.tsx` | Remote hosts |
| CP-98 | Pull request cards and CI lines | `tools/pull-requests/`, `messages/notices/NativeChatPullRequestEventLine.tsx` | No pull-request detection (settled) |
| CP-99 | Memory updated, tidy-up, look around | `NativeChatMemoryUpdatedRow.tsx`, `tidyUp.*`, `lookAround.*` | Orca memory |
| CP-100 | Browser page button | `tools/runs/NativeChatBrowserPageButton.tsx` | Orca's browser |

## Totals
Have 8 (CP-31, 33, 38, 57, 58, 63, 65, 81) · Partial 27 · Missing 50 · Out 15 (CP-29, 56, 88 to 100).
Cost of partial and missing: S 24 · M 36 · L 17.
