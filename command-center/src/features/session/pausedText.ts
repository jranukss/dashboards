/** Sentences the page announces for paused messages (copy.md C-CHAT-26, C-CHAT-29, C-CHAT-32, C-CHAT-34). */

export const pausedLine = (count: number) =>
  count > 1 ? `Claude hasn't read these ${count} messages yet. They go in order after your next message, or press Resume.` : "Claude hasn't read this message yet. It goes after your next message, or press Resume."

export const sendFailedLine = (reason: string) => `Couldn't send: ${reason}. Press Send to try again.`

export const removedAllLine = (count: number) => (count > 1 ? `Removed ${count} paused messages.` : 'Removed the paused message.')

export const liftedLine = (count: number) => (count > 1 ? 'Your paused messages go to Claude after this turn.' : 'Your paused message goes to Claude after this turn.')

/** Edit pressed on a queued message Claude has just taken: announced once and shown beside the queue for 5 s. */
export const takenLine = 'Claude already has this message.'
