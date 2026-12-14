// T22.01 spike: bot item notes are left out (bots), so no row is folded away and every row with content draws.
export const rowDrawsNothing = (): boolean => false
export const foldBotItemNotes = <T>(messages: T): T => messages
