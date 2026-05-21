export type UiTheme = 'dark' | 'light' | 'midnight'

export interface AppSettings {
  /** false = Enter换行，Shift+Enter发送（默认）；true = Enter发送，Shift+Enter换行 */
  enterToSend: boolean
  /** 新建对话时的默认工作目录，null 表示使用 HOME */
  defaultCwd: string | null
  /** 定时任务触发时是否自动弹出窗口 */
  showWindowOnSchedulerTrigger: boolean
  /** react-syntax-highlighter Prism 主题名 */
  codeTheme: string
  /** 界面主题 */
  uiTheme: UiTheme
  /** 开机自动启动 */
  launchOnStartup: boolean
  /** 关闭窗口时最小化到托盘（而非退出），仅 macOS 有效 */
  closeToTray: boolean
}

export const DEFAULT_SETTINGS: AppSettings = {
  enterToSend: false,
  defaultCwd: null,
  showWindowOnSchedulerTrigger: true,
  codeTheme: 'oneDark',
  uiTheme: 'dark',
  launchOnStartup: false,
  closeToTray: true,
}
