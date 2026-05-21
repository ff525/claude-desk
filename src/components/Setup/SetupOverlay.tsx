import React, { useEffect, useRef, useState } from 'react'
import type { SetupPhase } from '../../hooks/useSetupStatus'

interface SetupOverlayProps {
  phase: SetupPhase
  logs: string[]
  errorMsg: string
  retry: () => void
  onFaded: () => void
}

export function SetupOverlay({ phase, logs, errorMsg, retry, onFaded }: SetupOverlayProps) {
  const [visible, setVisible] = useState(true)
  const logsEndRef = useRef<HTMLDivElement>(null)

  // When ready, wait 700ms then fade out, then notify parent
  useEffect(() => {
    if (phase === 'ready') {
      const timer = setTimeout(() => setVisible(false), 700)
      return () => clearTimeout(timer)
    }
  }, [phase])

  // Auto-scroll logs to bottom
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  const openNodeJs = () => {
    // Use the electron shell via a custom link target
    window.open('https://nodejs.org', '_blank')
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-bg-primary flex flex-col transition-opacity duration-400"
      style={{ opacity: visible ? 1 : 0 }}
      onTransitionEnd={() => { if (!visible) onFaded() }}
    >
      {/* Drag region at top */}
      <div
        className="flex-shrink-0 h-10 w-full"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      />

      {/* Content area */}
      <div className="flex-1 flex flex-col items-center justify-center px-8 gap-6">
        {phase === 'checking' && (
          <>
            <Spinner />
            <p className="text-text-secondary text-sm">正在检测运行环境…</p>
          </>
        )}

        {phase === 'ready' && (
          <>
            <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center">
              <svg className="w-6 h-6 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-text-secondary text-sm">环境就绪</p>
          </>
        )}

        {phase === 'missing-node' && (
          <div className="max-w-sm text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-red-500/20 flex items-center justify-center">
              <svg className="w-6 h-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
            </div>
            <div>
              <p className="text-text-primary font-medium mb-1">需要安装 Node.js</p>
              <p className="text-text-secondary text-sm leading-relaxed">
                ClaudeDesk 需要 Node.js 才能运行 Claude CLI。请先安装 Node.js（推荐 v18 及以上），安装完成后重新启动应用。
              </p>
            </div>
            <button
              onClick={openNodeJs}
              className="px-4 py-2 bg-accent-blue hover:bg-accent-blue/80 text-white text-sm rounded-lg transition-colors"
            >
              前往 nodejs.org 下载
            </button>
          </div>
        )}

        {phase === 'installing' && (
          <div className="w-full max-w-lg flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <Spinner />
              <div>
                <p className="text-text-primary text-sm font-medium">正在安装 Claude CLI…</p>
                <p className="text-text-muted text-xs">npm install -g @anthropic-ai/claude-code</p>
              </div>
            </div>
            <div className="bg-bg-tertiary rounded-lg p-3 h-48 overflow-y-auto font-mono text-xs text-text-secondary leading-relaxed">
              {logs.length === 0 ? (
                <span className="text-text-muted">等待输出…</span>
              ) : (
                logs.map((line, i) => (
                  <div key={i}>{line}</div>
                ))
              )}
              <div ref={logsEndRef} />
            </div>
          </div>
        )}

        {phase === 'install-error' && (
          <div className="max-w-sm text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-red-500/20 flex items-center justify-center">
              <svg className="w-6 h-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <div>
              <p className="text-text-primary font-medium mb-1">安装失败</p>
              <p className="text-text-secondary text-sm leading-relaxed font-mono break-all">{errorMsg}</p>
            </div>
            <button
              onClick={retry}
              className="px-4 py-2 bg-accent-blue hover:bg-accent-blue/80 text-white text-sm rounded-lg transition-colors"
            >
              重试
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function Spinner() {
  return (
    <div className="w-8 h-8 rounded-full border-2 border-border-default border-t-accent-blue animate-spin flex-shrink-0" />
  )
}
