import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type { Skill } from '../types/skill'
import { ipc } from '../bridge/ipc'

interface SkillsState {
  skills: Skill[]
  isLoading: boolean
  selectedSkill: string | null

  // Actions
  loadSkills: () => Promise<void>
  toggleSkill: (name: string, enabled: boolean) => Promise<void>
  saveSkill: (name: string, content: string) => Promise<void>
  deleteSkill: (name: string) => Promise<void>
  selectSkill: (name: string | null) => void
}

export const useSkillsStore = create<SkillsState>()(
  immer((set, get) => ({
    skills: [],
    isLoading: false,
    selectedSkill: null,

    loadSkills: async () => {
      set(s => { s.isLoading = true })
      try {
        const skills = await ipc.api.listSkills()
        set(s => { s.skills = skills })
      } finally {
        set(s => { s.isLoading = false })
      }
    },

    toggleSkill: async (name, enabled) => {
      // Optimistic update
      set(s => {
        const skill = s.skills.find(sk => sk.name === name)
        if (skill) skill.enabled = enabled
      })
      await ipc.api.toggleSkill({ name, enabled })
    },

    saveSkill: async (name, content) => {
      await ipc.api.saveSkill({ name, content })
      set(s => {
        const existing = s.skills.find(sk => sk.name === name)
        if (existing) {
          existing.content = content
        } else {
          s.skills.push({ name, content, enabled: false })
        }
      })
    },

    deleteSkill: async (name) => {
      await ipc.api.deleteSkill(name)
      set(s => {
        s.skills = s.skills.filter(sk => sk.name !== name)
        if (s.selectedSkill === name) s.selectedSkill = null
      })
    },

    selectSkill: (name) => set(s => { s.selectedSkill = name }),
  }))
)

export function useEnabledSkills() {
  const { skills } = useSkillsStore()
  return skills.filter(s => s.enabled)
}
