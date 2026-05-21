import React, { useEffect, useState } from 'react'
import * as Switch from '@radix-ui/react-switch'
import * as Dialog from '@radix-ui/react-dialog'
import { useSkillsStore } from '../../store/skillsStore'
import type { Skill } from '../../types/skill'

interface SkillEditorProps {
  skill: Skill | null
  isNew?: boolean
  onClose: () => void
}

function SkillEditor({ skill, isNew, onClose }: SkillEditorProps) {
  const { saveSkill } = useSkillsStore()
  const [name, setName] = useState(skill?.name ?? '')
  const [content, setContent] = useState(skill?.content ?? '')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!name.trim() || !content.trim()) return
    setSaving(true)
    await saveSkill(name.trim(), content.trim())
    setSaving(false)
    onClose()
  }

  return (
    <div className="flex flex-col gap-3 h-full">
      {isNew && (
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Skill name (e.g. my-skill)"
          className="w-full px-3 py-2 rounded-lg bg-bg-secondary border border-border-default text-text-primary text-sm outline-none focus:border-accent-blue/50"
        />
      )}
      <textarea
        value={content}
        onChange={e => setContent(e.target.value)}
        placeholder="# Skill Name&#10;&#10;Describe what this skill does and how to use it..."
        className="flex-1 w-full px-3 py-2 rounded-lg bg-bg-secondary border border-border-default text-text-primary text-sm font-mono outline-none focus:border-accent-blue/50 resize-none"
        style={{ minHeight: '200px' }}
      />
      <div className="flex gap-2 justify-end">
        <button
          onClick={onClose}
          className="px-3 py-1.5 text-sm text-text-secondary hover:text-text-primary transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !name.trim() || !content.trim()}
          className="px-4 py-1.5 text-sm bg-accent-blue/20 hover:bg-accent-blue/30 text-accent-blue rounded-lg transition-colors disabled:opacity-40"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  )
}

interface SkillItemProps {
  skill: Skill
  isSelected: boolean
  onSelect: () => void
}

function SkillItem({ skill, isSelected, onSelect }: SkillItemProps) {
  const { toggleSkill, deleteSkill } = useSkillsStore()
  const [editOpen, setEditOpen] = useState(false)

  return (
    <>
      <div
        className={`
          px-3 py-2.5 rounded-lg cursor-pointer transition-colors group
          ${isSelected ? 'bg-bg-active' : 'hover:bg-bg-hover'}
        `}
        onClick={onSelect}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-text-primary font-medium truncate flex-1">
            {skill.name}
          </span>
          <Switch.Root
            checked={skill.enabled}
            onCheckedChange={v => toggleSkill(skill.name, v)}
            onClick={e => e.stopPropagation()}
            className="w-8 h-4 rounded-full bg-bg-tertiary data-[state=checked]:bg-accent-blue transition-colors outline-none cursor-pointer flex-shrink-0"
          >
            <Switch.Thumb className="block w-3 h-3 rounded-full bg-white shadow translate-x-0.5 data-[state=checked]:translate-x-4 transition-transform" />
          </Switch.Root>
        </div>

        {isSelected && (
          <div className="flex gap-2 mt-2">
            <button
              className="text-xs text-accent-blue hover:underline"
              onClick={e => { e.stopPropagation(); setEditOpen(true) }}
            >
              Edit
            </button>
            <button
              className="text-xs text-accent-red hover:underline"
              onClick={e => { e.stopPropagation(); deleteSkill(skill.name) }}
            >
              Delete
            </button>
          </div>
        )}
      </div>

      <Dialog.Root open={editOpen} onOpenChange={setEditOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-40" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[560px] max-h-[80vh] bg-bg-secondary border border-border-default rounded-xl shadow-2xl p-5 flex flex-col gap-4">
            <Dialog.Title className="text-base font-semibold text-text-primary">
              Edit Skill: {skill.name}
            </Dialog.Title>
            <SkillEditor skill={skill} onClose={() => setEditOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}

export function SkillsPanel({ headerless }: { headerless?: boolean }) {
  const { skills, isLoading, loadSkills, selectedSkill, selectSkill } = useSkillsStore()
  const [newSkillOpen, setNewSkillOpen] = useState(false)

  useEffect(() => {
    loadSkills()
  }, [loadSkills])

  return (
    <aside className="flex flex-col h-full bg-bg-secondary">
      {/* Header — hidden when parent supplies its own tab header */}
      {!headerless && (
        <div className="px-3 py-3 border-b border-border-subtle flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">Skills</h3>
          <button
            onClick={() => setNewSkillOpen(true)}
            className="w-6 h-6 rounded-md bg-bg-tertiary hover:bg-bg-hover text-text-secondary hover:text-text-primary flex items-center justify-center text-base transition-colors"
            title="New Skill"
          >
            +
          </button>
        </div>
      )}

      {/* List */}
      <div className="flex-1 overflow-y-auto p-2">
        {headerless && (
          <button
            onClick={() => setNewSkillOpen(true)}
            className="w-full flex items-center gap-1.5 px-3 py-1.5 mb-1 rounded-md
                       text-xs text-text-muted hover:text-accent-blue hover:bg-bg-hover
                       transition-colors cursor-pointer"
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            New Skill
          </button>
        )}
        {isLoading ? (
          <div className="px-3 py-4 text-xs text-text-muted">Loading skills...</div>
        ) : skills.length === 0 ? (
          <div className="px-3 py-4 text-xs text-text-muted">
            No skills yet. Click + to create one.
          </div>
        ) : (
          skills.map(skill => (
            <SkillItem
              key={skill.name}
              skill={skill}
              isSelected={selectedSkill === skill.name}
              onSelect={() => selectSkill(selectedSkill === skill.name ? null : skill.name)}
            />
          ))
        )}
      </div>

      {/* Footer hint */}
      <div className="px-3 py-2 border-t border-border-subtle">
        <p className="text-xs text-text-muted">
          Type <kbd className="bg-bg-tertiary px-1 rounded text-text-secondary">/</kbd> in chat to use skills
        </p>
      </div>

      {/* New skill dialog */}
      <Dialog.Root open={newSkillOpen} onOpenChange={setNewSkillOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-40" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[560px] max-h-[80vh] bg-bg-secondary border border-border-default rounded-xl shadow-2xl p-5 flex flex-col gap-4">
            <Dialog.Title className="text-base font-semibold text-text-primary">
              New Skill
            </Dialog.Title>
            <SkillEditor skill={null} isNew onClose={() => setNewSkillOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </aside>
  )
}
