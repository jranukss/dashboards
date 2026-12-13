# Queue, viewport and media: partial and missing features

Same rules as `transcript.md`. Paths under `native-chat/`. Our queue rules stay as Juan set them (Q-067 to Q-075, `../v2/screens/session-view.md` "Paused messages" and "Editing a queued message"); one action keeps one name across rows, so Orca's "Delete" is our **Remove** and Orca's "Send all" is our **Resume** (both already built).

## Queue

### CP-59 · Steer · Must · M
- Match Orca: `queue/NativeChatQueuedMessageSendNow.tsx` ("Steer", "Send now, while the agent keeps working"), `src/main/claude/sdk-transport/claude-agent-sdk-user-message-queue.ts`, steer marks (`src/shared/native-chat/native-chat-steer-marks.ts`), `steer.*` copy ("Steer · waiting to be read", "Not answered", "Not answered before Stop").
- Deltas: a steered message is not queued, so Q-069 C's pause does not apply to it; if Stop comes before Claude reads it, it shows "Not answered before Stop" (Orca) and is **not** sent again by itself.
- AC 1. While Claude works, when Juan presses Steer on a queued row (or uses the steer key), then the message goes to Claude now, the turn keeps going and the row shows "Steer · waiting to be read" until Claude reads it.
- AC 2. Given Claude reads it, then it shows in the transcript as Juan's message at that point.
- AC 3. Given Stop comes first, then "Not answered before Stop" shows on it and nothing is resent.
- AC 4. Steer is absent while Claude is idle (Send is the action then) and on an archived project's session.

### CP-60 · Interrupt & send · Must · S
- Match Orca: `queue/NativeChatQueuedMessageSendNow.tsx` ("Interrupt & send", "Stop the agent's current turn and send this message now").
- Deltas: the interrupt is our Stop; per Q-069 C, the other queued messages turn Paused, and the interrupting message itself starts the next turn, which lifts the pause (Q-070 A). So the result is Stop, then this message, then the rest in order.
- AC 1. While Claude works, when Juan presses Interrupt & send on a queued row, then the turn stops and that message starts the next turn.
- AC 2. The task shows In progress throughout; it never passes through Waiting for you with "Stopped by you" for this stop.

### CP-61 · Reorder queued messages · Should · M
- Match Orca: `queue/NativeChatQueuedMessageRows.tsx` (dnd-kit sortable, 4 px activation, "Drag to reorder, or use the Up and Down arrow keys.", "The queue changed before this move. Try dragging the message again.").
- Deltas: reorders Queued and Paused rows within their own group; a row held by an open edit (Q-071 B) cannot be moved.
- AC 1. When Juan drags a queued row, or focuses its handle and presses Up or Down, then it moves one place and goes to Claude in the new order.
- AC 2. Given Claude took a message during the drag, then the move is refused with Orca's message and the order is unchanged.

## Viewport

### CP-62 · Find in chat · Must · L
- Match Orca: `viewport/find/` (bar, matches, Previous match, Next match, "No results", "Chat search incomplete", folded text opened while matched), key Ctrl+F / Cmd+F (`src/shared/keybindings/definitions-core-4.ts` `chat.find`).
- Deltas: in the terminal view Ctrl+F goes to Claude Code (our rule: every key but Ctrl+] and Ctrl+[ goes to the terminal).
- AC 1. When Juan presses Ctrl+F in the chat, then the find bar opens with focus in it; Enter goes to the next match, Shift+Enter to the previous.
- AC 2. Given a match inside a folded row (long message, tool output, thinking), then the row opens while the match is current.
- AC 3. Given earlier history is not loaded, then "Chat search incomplete" shows.
- AC 4. Escape closes the bar and returns focus where it was; it never closes the page.

### CP-64 · "New" marker · Should · S
- Match Orca: `viewport/new-rows/NativeChatNewRowsMarker.tsx` ("New"; `newRowsAnnouncement`).
- AC 1. Given rows arrived while Juan was scrolled up or away, then a "New" marker sits above the first unseen row; the C-CHAT-23 control stays.

### CP-66 · Rail of your messages · Should · M
- Match Orca: `viewport/rail/NativeChatMessageRail.tsx`, `NativeChatRailMessagePanel.tsx` ("Your messages", "Filter your messages", "No matches").
- AC 1. Given a long chat, then a rail beside the transcript marks each of Juan's messages; hovering it lists them, filterable; a pick scrolls there.
- AC 2. At 360 px the rail is hidden (no room), like Orca on a narrow pane.

### CP-67 · Add selection to chat · Should · M
- Match Orca: `selection-quotes/SelectionAddToChatPopover.tsx`, `NativeChatSelectionQuote.tsx`, `AddToChatMenu.tsx` ("Add to chat"; 500 ms after a double-click).
- Deltas: the target list holds only this session's message box (no other agents or chats, CP-95, CP-96).
- AC 1. When Juan selects text in the transcript, then "Add to chat" shows; pressing it quotes the text into the box, unsent.

### CP-68 · Right-click menu · Should · M
- Match Orca: `pane/actions/NativeChatContextMenuItems.tsx`, `use-native-chat-context-menu.tsx` (each row runs the same action as its hover or click surface).
- Deltas: rows are only actions we have (Copy, Reply, Fork, Rewind, Open file, Copy session ID); no Split or Orca session ID.
- AC 1. When Juan right-clicks a row, then the menu shows that row's actions; Shift+F10 or the Menu key opens it from the keyboard.

### CP-69 · Long chats stay fast · Should · L
- Match Orca: `viewport/virtualization/NativeChatTranscriptItems.tsx` (rows drawn near the viewport, measured heights cached).
- AC 1. Given a chat with 5,000 rows loaded, then scrolling stays smooth and Find (CP-62) still finds rows that are not drawn.

## Media

### CP-70 · Image tiles and gallery · Should · M
- Match Orca: `media/images/NativeChatImageTile.tsx` (80 px), `NativeChatImageAttachments.tsx`, `media/images/gallery/` (arrows, "Image ‹n› of ‹m› in this view", focus returns).
- AC 1. Given a message with images (Juan's or Claude's), then they show as tiles; a click opens the gallery at that image; arrows move between images near that part of the chat.
- AC 2. Escape closes the gallery and focus returns to the tile.

### CP-71 · Notes on images and video · Could · L
- Match Orca: `media/notes/` (box an area, pin a spot, numbered notes, video frames, "Copied as PNG"), `src/shared/native-chat/media-notes/`.
- AC 1. When Juan adds notes to an image and presses Add, then the image with its numbered marks and the notes go into the box as one attachment.
- AC 2. Discard drops the notes; the original image is never changed on disk.

### CP-72 · Text and file preview · Should · M
- Match Orca: `media/text/NativeChatTextAttachmentPreview.tsx`, `AttachmentTextScrollView.tsx`, `media/files/NativeChatAttachmentPreview.tsx` (CSV grid up to 1 MB), `textAttachmentPreview.*` copy.
- Deltas: "Open in Orca browser" is dropped; "Open in editor" opens the system's default app.
- AC 1. When Juan opens a text attachment, then it shows with Copy contents and Save file; a file too large to copy says "This file is too large to copy. Save it instead."

### CP-73 · Image menu · Should · S
- Match Orca: `media/images/NativeChatImageActionsMenu.tsx` (Copy image, Download; "Image copied", "The image is too large to copy.").
- AC 1. When Juan picks Copy image, then the image is on the clipboard and "Image copied" shows inline.
