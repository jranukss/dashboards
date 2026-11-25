import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChatItem } from '../../../shared/chat.ts'
import { fetchHistory, useSessionStream } from '../../data/sessions.ts'

type YouItem = Extract<ChatItem, { kind: 'you' }>

interface History {
  status: 'loading' | 'ready' | 'failed'
  items: readonly ChatItem[]
  /** The cursor of the page before the oldest one shown; undefined when the conversation starts there. */
  earlier: number | undefined
  /** Claude has worked in this session and its transcript is gone (C-CHAT-18). */
  gone: boolean
  /** Start time of the last turn that had ended when the transcript was read: the stream's items of turns up to it are in `items` (T16.21). 0 when none. */
  endedTurns: number
}

/**
 * Everything the page shows of one conversation: the last page of history (older pages on request), then what the stream carries.
 * Juan's messages Claude has not taken are kept apart: `queued` shows above the box, `paused` waits for T16.16; neither is in `items`.
 */
export function useConversation(sessionId: string) {
  const stream = useSessionStream(sessionId)
  const [history, setHistory] = useState<History>({ status: 'loading', items: [], earlier: undefined, gone: false, endedTurns: 0 })
  const [loadingOlder, setLoadingOlder] = useState(false)

  useEffect(() => {
    let current = true
    void fetchHistory(sessionId).then((got) => {
      if (!current) return
      setHistory(got.ok ? { status: 'ready', items: got.items, earlier: got.earlier, gone: !!got.gone, endedTurns: got.endedTurns ?? 0 } : { status: 'failed', items: [], earlier: undefined, gone: false, endedTurns: 0 })
    })
    return () => {
      current = false
    }
  }, [sessionId])

  const earlier = history.earlier
  const loadOlder = useCallback(async () => {
    if (earlier === undefined || loadingOlder) return
    setLoadingOlder(true)
    const got = await fetchHistory(sessionId, earlier)
    if (got.ok) setHistory((before) => ({ ...before, items: [...got.items, ...before.items], earlier: got.earlier }))
    setLoadingOlder(false)
  }, [sessionId, earlier, loadingOlder])

  const { items, earlierCount, queued, paused } = useMemo(() => {
    const queued: YouItem[] = []
    const paused: YouItem[] = []
    const shown: ChatItem[] = []
    for (const item of stream.items) {
      if (item.kind === 'you' && item.queued) queued.push(item)
      else if (item.kind === 'you' && item.paused) paused.push(item)
      // A turn that had ended when the transcript was read is the transcript's: the stream's copy would show it twice (T16.21).
      else if (!('turn' in item) || item.turn === undefined || item.turn > history.endedTurns) shown.push(item)
    }
    // The turn running when the page opened is the stream's: the transcript's lines of it would show each of its items twice (T16.19).
    const turnStart = stream.turnStartedAt
    const before = turnStart === undefined ? history.items : history.items.filter((item) => item.at < turnStart)
    return { items: [...before, ...shown], earlierCount: before.length, queued, paused }
  }, [history.items, history.endedTurns, stream.items, stream.turnStartedAt])

  return {
    items,
    /** How many of the first `items` came from the transcript. */
    earlierCount,
    queued,
    paused,
    live: stream.live,
    prompts: stream.prompts,
    /** The history and the first read of the live state are both in. */
    loaded: history.status !== 'loading' && stream.live !== undefined,
    historyFailed: history.status === 'failed',
    transcriptGone: history.gone,
    hasOlder: earlier !== undefined,
    loadingOlder,
    loadOlder,
  }
}
