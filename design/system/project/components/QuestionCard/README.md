# QuestionCard

Claude asks 1 to 4 questions with 2 to 4 options each, plus "Other".

**Level:** Organism

**Use:** The chat view, docked above the composer like a PermissionCard. Answered, it becomes a receipt in the log listing each question and the answer.

**Rules:**
- Every question is a `fieldset` with its question as the `legend` (a short header tag first). One question may allow several answers (`multi`), shown with "Choose all that apply" and checkboxes; otherwise radios.
- Every question has an **Other** option last (C-Q-2). Choosing it reveals a text input ("Type your answer") named "Your answer to: ‹question›". Other with no text does not count as an answer.
- **Send answers** (C-Q-1) stays disabled until every question has an answer, and the reason is shown beside it: "Answer every question to send." (the TR-024 pattern: a visible reason linked with `aria-describedby`).
- There is no Skip. Claude Code cannot continue without an answer; Stop (composer) cancels the turn, and the card then reads "Claude no longer needs this." (C-PERM-9)
- The card is at most 60% of the window high (520px at most) and shrinks to the room the dock has, never below `dock-min` (15rem; 20rem under 480px). Its heading and its footer (**Send answers** and the reason) never scroll; the questions in between do (TR-044). The DOM is `.cc-prompt__head`, `.cc-prompt__scroll`, `.cc-prompt__foot` > `.cc-prompt__actions`, as in PermissionCard.

**You provide:** `questions` `[{id, header, question, multi, options: [{label, description}]}]`, `answers` `{id: {values, other}}` (`other`: null when Other is off, a string when on), `onChange(id, answer)`, `onSubmit`, `state` (`pending` · `answered` · `cancelled` · `lost`), `busy`, `docked`, `time`.

**States:** Pending with nothing answered, partly answered, all answered, Other open, one question, four questions (scrolls), busy, answered receipt ("Answered", C-Q-3), cancelled, lost, narrow, docked in a short box (questions scroll, heading and footer stay), light and dark.

**Accessibility:** `section` named by its heading (`tabIndex=-1`). Each fieldset is a native radio group or checkbox group (arrow keys, Space). Send is a real disabled button with its reason read as its description. Arrival is announced through the log's status region ("Claude has 2 questions for you"). Focus is not moved while Juan types; Respond from Home focuses the heading.
