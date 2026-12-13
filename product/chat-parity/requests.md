# Requests: partial and missing features (CP-32 to CP-37)

Same rules as `transcript.md` (match Orca, deltas only; Q-076 A, Q-077 C, Q-089 A). Paths under `native-chat/`. Our rules that stay: cards dock above the message box, oldest first, one per request; the task's status and C-ASK question line (sessions.md rules 6, 11); one toast and notification per request (rule 18); receipts in the transcript (CP-33, have). Flow: `../v2/flows/answer-claude.md`.

### CP-32 · Permission card, Orca's way · Must · M
- Match Orca: `prompts/NativeChatApprovalCard.tsx`, `NativeChatApprovalActions.tsx`, `NativeChatApprovalOption.tsx`, `NativeChatApprovalDetail.tsx`, `NativeChatApprovalReplyFooter.tsx`, `approval.*` copy ("Allow ‹tool›?", "Needs access to", "Or tell Claude what to do instead…", "Deny and send").
- Deltas: "Always allow" keeps our rule wording and scope (`ruleWords`), since Orca's card has no such row for Claude rules; Escape folds the card (Orca) and never denies.
- AC 1. Given a request, then the default answer is filled and focused when the card opens; Details opens the whole command or path.
- AC 2. Given focus is on the card, when Juan types a letter, then focus moves to the reply line with that letter in it, and the answers narrow to Deny and send.
- AC 3. When Juan presses Deny and send, then Claude gets the denial with his words, and the receipt shows them.
- AC 4. Given the card replaced a draft Juan was typing, then his next keys are not taken by the card (Orca's rule).

### CP-34 · Question card, Orca's way · Must · M
- Match Orca: `prompts/NativeChatQuestionCard.tsx`, `NativeChatQuestionCardHeader.tsx`, `NativeChatQuestionOption.tsx`, `NativeChatQuestionAnswerField.tsx`, `NativeChatQuestionConfirmButton.tsx`, `NativeChatQuestionAttachments.tsx`, `question.*` copy.
- AC 1. Given several questions, then the card shows "‹n› of ‹m›" with Previous and Next, and earlier answers are kept when going back.
- AC 2. Given a single-choice question, when Juan picks an option, then the card moves to the next question.
- AC 3. Given no answer yet, then the button reads Skip (or Skip and submit on the last); with an answer it reads Next or Submit.
- AC 4. Given Claude marks an option Recommended, then it shows the "Recommended" tag.
- AC 5. Given Juan attaches files to an answer, then at most Orca's limit (set in `prompts/NativeChatQuestionAttachments.tsx` and its callers) are accepted, with "An answer takes up to ‹n› files."
- AC 6. A half-made answer survives closing and reopening the session page in the same app run.

### CP-35 · Plan card · Must · S
- Match Orca: `prompts/NativeChatApprovalActions.tsx` plan answers ("Send and keep planning", "Or tell Claude what to change…").
- Deltas: the approve choices keep ours (start with Accept edits, or with Ask), C-PLAN copy.
- AC 1. When Juan types a change and presses Send and keep planning, then Claude stays in Plan mode and gets his words; the task stays Waiting for you until Claude replies.

### CP-36 · Trust this folder? · Should · S
- Match Orca: `approval.*` "Trust this folder?", "The agent asks before it can read, edit and run files in this folder.", "Trust folder".
- Deltas: only where Claude Code itself asks (a folder never trusted before); Command Center never trusts a folder without Juan's press.
- AC 1. Given Claude Code asks to trust the folder, then the card shows and Trust folder answers it. AC 2. Given Juan declines, then the session stops with the reason, and the task goes to Waiting for you.

### CP-37 · Sign-in requested by a tool · Should · M
- Match Orca: `prompts/NativeChatUrlRequest.tsx`, `urlRequest.*` copy.
- AC 1. Given a tool asks Juan to sign in, then the card shows Open sign-in page and Decline; the page opens only in the system browser.
- AC 2. After Open, then "Opened the sign-in page in your browser." and Open again show; when it finishes, "Sign-in finished".
- AC 3. The sign-in URL is never shown inside the app's own window.
