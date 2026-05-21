import { useState, useEffect, useCallback } from 'react'
import { ipc } from '../bridge/ipc'

export type SetupPhase = 'checking' | 'ready' | 'missing-node' | 'installing' | 'install-error'

export function useSetupStatus() {
  const [phase, setPhase] = useState<SetupPhase>('checking')
  const [logs, setLogs] = useState<string[]>([])
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    // Subscribe to install events before calling getSetupStatus so no events are missed
    const unsubProgress = ipc.api.onInstallProgress(({ line }) => {
      setLogs(prev => [...prev.slice(-59), line])
    })
    const unsubDone = ipc.api.onInstallDone(({ success, error }) => {
      if (success) {
        setPhase('ready')
      } else {
        setPhase('install-error')
        setErrorMsg(error ?? 'Unknown error')
      }
    })

    ipc.api.getSetupStatus().then((status) => {
      if (status.claudeInstalled) {
        setPhase('ready')
        return
      }
      if (!status.nodeInstalled) {
        setPhase('missing-node')
        return
      }
      // Node.js present but claude CLI missing → auto install
      setPhase('installing')
      ipc.api.installCli()
    })

    return () => {
      unsubProgress()
      unsubDone()
    }
  }, [])

  const retry = useCallback(() => {
    setPhase('installing')
    setLogs([])
    setErrorMsg('')
    ipc.api.installCli()
  }, [])

  return { phase, logs, errorMsg, retry }
}
