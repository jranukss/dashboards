import type { CcBridge, HelperBridge } from '../../../shared/bridge.ts'

/** The preload's helper calls: present in the desktop app, absent in a browser (the test harness), where nothing can restart a helper. */
export const helperBridge = (): HelperBridge | undefined => (window as { cc?: Partial<CcBridge> }).cc?.helper
