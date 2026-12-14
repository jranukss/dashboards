// T22.01 spike: Orca's chat surface, transcript and permission card drawn from journal.ts.
import { createRoot } from 'react-dom/client'
import './styles.css'
import { journalItems } from './journal'
import { projectStructuredAgentSessionMessages } from '@orca/renderer/src/components/native-chat/conversation/projection/structured-agent-session-message-projection'
import { TooltipProvider } from '@orca/renderer/src/components/ui/tooltip'
import { NativeChatSurface } from '@orca/renderer/src/components/native-chat/NativeChatSurface'
import { NativeChatMessageList } from '@orca/renderer/src/components/native-chat/NativeChatMessageList'
import { NativeChatStructuredPromptCard } from '@orca/renderer/src/components/native-chat/prompts/NativeChatStructuredPromptCard'

const noop = () => {}
const scheme = new URLSearchParams(location.search).get('scheme') === 'dark' ? 'dark' : 'light'
document.documentElement.classList.toggle('dark', scheme === 'dark')
const surface = {
  rootRef: { current: null }, rootProps: {}, appearance: { colorScheme: scheme }, onLinkClick: noop, openFile: noop,
  sessionHistory: null, find: { isOpen: false, query: '' }, menu: null, linkActionRequest: null, closeLinkActions: noop
} as never
const transcriptItems = journalItems.slice(0, -1)
const session = {
  agent: 'claude', sessionId: 'spike', status: 'idle', messages: projectStructuredAgentSessionMessages(transcriptItems, [], []), hasMore: false, loadingEarlier: false, olderHistoryGeneration: 0,
  readPhase: 'ready', loadEarlier: async () => ({ kind: 'none' }), conversationKey: 'spike'
} as never
const prompt = journalItems.at(-1) as never
const promptResponse = { holds: () => false, respond: async () => {} } as never

createRoot(document.getElementById('root')!).render(
  <TooltipProvider>
  <div style={{ height: '100vh', width: 720, margin: '0 auto' }}>
    <NativeChatSurface surface={surface} working={false}>
      <NativeChatMessageList session={session} journalItems={transcriptItems} journalSubmissions={[]} isWorking={false} expandSignal={false} isVisible />
      <NativeChatStructuredPromptCard prompt={prompt} promptResponse={promptResponse} onCancel={noop} shouldFocus={false} answerInputRef={{ current: null }} />
    </NativeChatSurface>
  </div>
  </TooltipProvider>
)
