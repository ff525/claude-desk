import { useEffect } from 'react'
import { useSessionStore, useFilteredSessions } from '../store/sessionStore'

export function useSessionHistory() {
  const { loadSessions, isLoadingHistory } = useSessionStore()
  const sessions = useFilteredSessions()

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  return { sessions, isLoading: isLoadingHistory }
}
