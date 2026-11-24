import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { RESPOND_STATE } from '../session/respondFocus.ts'

const pageOf = (sessionId: string) => `/sessions/${encodeURIComponent(sessionId)}`

/** Respond for a session the app runs: its page, with focus on the oldest card's heading (flows/answer-claude.md step 4). */
export function useOpenAppSession(): (sessionId: string) => void {
  const navigate = useNavigate()
  return useCallback((sessionId) => void navigate(pageOf(sessionId), { state: RESPOND_STATE }), [navigate])
}

/** Open conversation for a session the app runs: its page (flows/start-in-claude.md, End state). */
export function useOpenConversation(): (sessionId: string) => void {
  const navigate = useNavigate()
  return useCallback((sessionId) => void navigate(pageOf(sessionId)), [navigate])
}
