import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { ipc } from '../bridge/ipc'
import type { AppSettings } from '../types/settings'
import { DEFAULT_SETTINGS } from '../types/settings'

interface SettingsState {
  settings: AppSettings
  isLoaded: boolean
  loadSettings: () => Promise<void>
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>
}

export const useSettingsStore = create<SettingsState>()(
  immer((set) => ({
    settings: { ...DEFAULT_SETTINGS },
    isLoaded: false,

    loadSettings: async () => {
      try {
        const settings = await ipc.api.getSettings()
        set((state) => {
          state.settings = settings
          state.isLoaded = true
        })
      } catch (err) {
        console.error('[settingsStore] Failed to load settings:', err)
        set((state) => {
          state.isLoaded = true
        })
      }
    },

    updateSettings: async (partial: Partial<AppSettings>) => {
      // Optimistic update
      set((state) => {
        Object.assign(state.settings, partial)
      })
      try {
        const updated = await ipc.api.setSettings(partial)
        set((state) => {
          state.settings = updated
        })
      } catch (err) {
        console.error('[settingsStore] Failed to save settings:', err)
      }
    },
  }))
)

export function useSettings() {
  return useSettingsStore((s) => s.settings)
}
