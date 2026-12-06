import type { StartupState } from '../../shared/bridge.ts'

/** C-HLP-12 to C-HLP-14: the title of each state. */
export const TITLES: Record<StartupState, string> = {
  'cant-start': 'Command Center couldn’t start its background helper',
  'keeps-stopping': 'The background helper keeps stopping',
  'cant-tell': 'Command Center can’t reach its background helper',
}

const sentence = (reason: string) => {
  const text = reason.trim().replace(/\.$/, '')
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`
}

/** The body of each state: the reason (for "keeps stopping" it is the sentence of C-HLP-13), what "can't tell" did not do (C-HLP-14), and where the log is. */
export function startupBody(state: StartupState, reason: string, logPath: string): string {
  const second = state === 'cant-tell' ? ' Command Center didn’t start a second one, so nothing runs twice.' : ''
  return `${sentence(reason)}${second} Details are in ${logPath}.`
}
