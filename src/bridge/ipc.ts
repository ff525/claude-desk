import type { ElectronAPI } from '../../electron/preload'

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}

export const ipc = {
  get api() {
    return window.electronAPI
  }
}
