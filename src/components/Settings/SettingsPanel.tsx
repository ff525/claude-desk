import React, { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Switch from '@radix-ui/react-switch'
import { useSettingsStore } from '../../store/settingsStore'
import { ipc } from '../../bridge/ipc'
import type { UiTheme } from '../../types/settings'

interface SettingsPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const CODE_THEMES = [
  { label: 'One Dark（默认）', value: 'oneDark' },
  { label: 'VS Code Dark+', value: 'vscDarkPlus' },
  { label: 'Dracula', value: 'dracula' },
  { label: 'Atom Dark', value: 'atomDark' },
  { label: 'Tomorrow', value: 'tomorrow' },
]

const UI_THEMES: { label: string; value: UiTheme; description: string }[] = [
  { label: '🌑 深色', value: 'dark', description: '经典深色背景' },
  { label: '🌓 午夜', value: 'midnight', description: '深蓝色调，类 GitHub Dark' },
  { label: '☀️ 浅色', value: 'light', description: '明亮白色背景' },
]

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-2 mt-5 first:mt-0">
      {children}
    </div>
  )
}

function SettingRow({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 border-b border-border-subtle last:border-0">
      <div className="flex-1 min-w-0">
        <div className="text-sm text-text-primary">{label}</div>
        {description && <div className="text-xs text-text-muted mt-0.5 leading-relaxed">{description}</div>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  )
}

export function SettingsPanel({ open, onOpenChange }: SettingsPanelProps) {
  const { settings, updateSettings } = useSettingsStore()
  const [cwdInput, setCwdInput] = useState(settings.defaultCwd ?? '')

  const toggle = (key: 'enterToSend' | 'showWindowOnSchedulerTrigger' | 'launchOnStartup' | 'closeToTray') => {
    updateSettings({ [key]: !settings[key] })
  }

  const handleCwdBlur = () => {
    const val = cwdInput.trim() || null
    updateSettings({ defaultCwd: val })
  }

  const handlePickFolder = async () => {
    const folder = await ipc.api.openFolderDialog()
    if (folder) {
      setCwdInput(folder)
      updateSettings({ defaultCwd: folder })
    }
  }

  // Sync cwdInput if settings change externally
  React.useEffect(() => {
    setCwdInput(settings.defaultCwd ?? '')
  }, [settings.defaultCwd])

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50 animate-in fade-in-0" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50
            w-[480px] max-h-[80vh] overflow-y-auto
            bg-bg-secondary border border-border-default rounded-xl shadow-2xl
            flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-border-subtle flex-shrink-0">
            <Dialog.Title className="text-sm font-semibold text-text-primary">
              设置
            </Dialog.Title>
            <Dialog.Close asChild>
              <button className="text-text-muted hover:text-text-primary transition-colors p-1 rounded">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </Dialog.Close>
          </div>

          {/* Body */}
          <div className="px-5 py-4">
            {/* ── 输入 ── */}
            <SectionLabel>输入</SectionLabel>
            <SettingRow
              label="Enter 键行为"
              description={settings.enterToSend
                ? 'Enter 发送，Shift+Enter 换行'
                : 'Enter 换行，Shift+Enter 发送（当前）'}
            >
              <Switch.Root
                checked={settings.enterToSend}
                onCheckedChange={() => toggle('enterToSend')}
                className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent
                  bg-bg-tertiary transition-colors focus-visible:outline-none
                  data-[state=checked]:bg-accent-blue"
              >
                <Switch.Thumb className="pointer-events-none block h-4 w-4 rounded-full bg-white shadow-lg
                  transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0" />
              </Switch.Root>
            </SettingRow>

            {/* ── 工作目录 ── */}
            <SectionLabel>工作目录</SectionLabel>
            <SettingRow
              label="默认工作目录"
              description="新建对话时使用的目录，留空则使用 HOME"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={cwdInput}
                  onChange={e => setCwdInput(e.target.value)}
                  onBlur={handleCwdBlur}
                  placeholder="~/Projects"
                  className="w-36 px-2 py-1 text-xs rounded bg-bg-primary border border-border-default
                    text-text-primary placeholder:text-text-muted outline-none focus:border-accent-blue/50"
                />
                <button
                  onClick={handlePickFolder}
                  className="p-1.5 rounded bg-bg-tertiary hover:bg-bg-hover border border-border-default
                    text-text-muted hover:text-text-primary transition-colors"
                  title="选择文件夹"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                  </svg>
                </button>
              </div>
            </SettingRow>

            {/* ── 外观 ── */}
            <SectionLabel>外观</SectionLabel>
            <SettingRow
              label="界面主题"
              description="切换整体配色风格"
            >
              <div className="flex gap-1.5">
                {UI_THEMES.map(t => (
                  <button
                    key={t.value}
                    title={t.description}
                    onClick={() => updateSettings({ uiTheme: t.value })}
                    className={`px-2.5 py-1 text-xs rounded border transition-colors
                      ${settings.uiTheme === t.value
                        ? 'bg-accent-blue/20 border-accent-blue/60 text-text-primary'
                        : 'bg-bg-tertiary border-border-default text-text-secondary hover:text-text-primary hover:border-border-default'
                      }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </SettingRow>
            <SettingRow
              label="代码高亮主题"
              description="Markdown 代码块的语法高亮配色方案"
            >
              <select
                value={settings.codeTheme}
                onChange={e => updateSettings({ codeTheme: e.target.value })}
                className="px-2 py-1 text-xs rounded bg-bg-primary border border-border-default
                  text-text-primary outline-none focus:border-accent-blue/50 cursor-pointer"
              >
                {CODE_THEMES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </SettingRow>

            {/* ── 定时任务 ── */}
            <SectionLabel>定时任务</SectionLabel>
            <SettingRow
              label="触发时自动弹窗"
              description="定时任务运行时自动显示并聚焦窗口"
            >
              <Switch.Root
                checked={settings.showWindowOnSchedulerTrigger}
                onCheckedChange={() => toggle('showWindowOnSchedulerTrigger')}
                className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent
                  bg-bg-tertiary transition-colors focus-visible:outline-none
                  data-[state=checked]:bg-accent-blue"
              >
                <Switch.Thumb className="pointer-events-none block h-4 w-4 rounded-full bg-white shadow-lg
                  transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0" />
              </Switch.Root>
            </SettingRow>

            {/* ── 系统 ── */}
            <SectionLabel>系统</SectionLabel>
            <SettingRow
              label="开机自动启动"
              description="登录 macOS 时自动在后台启动 ClaudeDesk"
            >
              <Switch.Root
                checked={settings.launchOnStartup}
                onCheckedChange={() => toggle('launchOnStartup')}
                className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent
                  bg-bg-tertiary transition-colors focus-visible:outline-none
                  data-[state=checked]:bg-accent-blue"
              >
                <Switch.Thumb className="pointer-events-none block h-4 w-4 rounded-full bg-white shadow-lg
                  transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0" />
              </Switch.Root>
            </SettingRow>
            <SettingRow
              label="关闭时最小化到托盘"
              description="点击关闭按钮时隐藏窗口而非退出（仅 macOS）"
            >
              <Switch.Root
                checked={settings.closeToTray}
                onCheckedChange={() => toggle('closeToTray')}
                className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent
                  bg-bg-tertiary transition-colors focus-visible:outline-none
                  data-[state=checked]:bg-accent-blue"
              >
                <Switch.Thumb className="pointer-events-none block h-4 w-4 rounded-full bg-white shadow-lg
                  transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0" />
              </Switch.Root>
            </SettingRow>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
