// T22.01 spike: a zustand store in the shape the chat reads (ADR-023 decision 2), everything else left out.
import { create } from 'zustand'

const state: Record<string, unknown> = {
  settings: { nativeChatFontSize: 14 },
  keybindings: {},
  unifiedTabsByWorktree: {},
  groupsByWorktree: {},
  tabsByWorktree: {},
  repos: [],
  agentStatusByPaneKey: {},
  runtimeEnvironments: [],
  rateLimits: null,
  isFullScreen: false,
  activeWorktreeId: null,
  sortEpoch: 0,
  dictationState: 'idle',
  usagePercentageDisplay: 'used'
}

export const useAppStore = create<Record<string, unknown>>()(() => state)
