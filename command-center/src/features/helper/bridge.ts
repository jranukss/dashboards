import type { CcBridge, HelperBridge } from '../../../shared/bridge.ts'

/** The preload's helper calls: present in the desktop app, absent in a browser (the test harness), where nothing can restart a helper. */
export const helperBridge = (): HelperBridge | undefined => (window as { cc?: Partial<CcBridge> }).cc?.helper

/** The whole preload bridge: `onCommand` is on it, not on `helper`. Absent in a browser. */
export const ccBridge = (): Partial<CcBridge> | undefined => (window as { cc?: Partial<CcBridge> }).cc
