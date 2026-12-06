import type { CcBridge, StartupBridge, StartupState } from '../../shared/bridge.ts'

/** `window.cc.startup`: only the whole-window helper page has it (the preload gives it to file pages). */
export const startupBridge = (): StartupBridge | undefined => (window as { cc?: Partial<CcBridge> }).cc?.startup

const STATES: readonly StartupState[] = ['cant-start', 'keeps-stopping', 'cant-tell']

/** The state in the page's URL (`?state=`); anything else reads as "couldn't start". */
export const stateFromSearch = (search: string): StartupState => STATES.find((state) => state === new URLSearchParams(search).get('state')) ?? 'cant-start'
