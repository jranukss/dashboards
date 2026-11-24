import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { RESPOND_STATE } from '../session/respondFocus.ts'

/** Respond for a session the app runs: its page, with focus on the oldest card's heading (flows/answer-claude.md step 4). */
export function useOpenAppSession(): (sessionId: string) => void {
  const navigate = useNavigate()
  return useCallback((sessionId) => void navigate(`/sessions/${encodeURIComponent(sessionId)}`, { state: RESPOND_STATE }), [navigate])
}
