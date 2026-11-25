import type { ClaudeSession } from '../../../shared/model.ts'

export type View = ClaudeSession['view']

/** C-CHAT-17 (with its ellipsis) and the polite announcement (without): what the page says while the other view starts. */
export const switchingText = (to: View) => `Switching to the ${to === 'terminal' ? 'terminal' : 'chat'}`
