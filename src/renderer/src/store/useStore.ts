import { create } from 'zustand'
import type {
  Task,
  TaskInput,
  GameState,
  GameDelta,
  Reward,
  SourceInfo,
  MissCategory,
  CalEvent,
  GcalStatus
} from '@shared/types'
import type { SkillId } from '@shared/constants'
import { toDateStr } from '@shared/date'
import { DAY_ROW_H } from '../lib/calendar'

// Week/day time-axis zoom bounds (px per hour row).
export const MIN_ROW_H = 18
export const MAX_ROW_H = 160

export type Tab = 'tasks' | 'profile'
export type CalView = 'month' | 'week' | 'day' | 'quarter' | 'year'
export type SourceFilter = 'all' | 'company' | 'personal'

export interface Celebration {
  id: string
  levelUps: GameDelta['levelUps']
  rewards: Reward[]
}

interface State {
  activeTab: Tab
  view: CalView
  rowH: number
  focusedDate: string
  filterSource: SourceFilter
  sources: SourceInfo[]
  tasks: Task[]
  gcalEvents: CalEvent[]
  gcalStatus: GcalStatus | null
  game: GameState | null
  loading: boolean
  celebrations: Celebration[]

  setTab: (t: Tab) => void
  setView: (v: CalView) => void
  setRowH: (h: number) => void
  setFocusedDate: (d: string) => void
  setFilter: (f: SourceFilter) => void

  loadAll: () => Promise<void>
  reloadTasks: () => Promise<void>
  reloadGame: () => Promise<void>
  reloadGcal: () => Promise<void>
  refresh: () => Promise<void>

  createTask: (input: TaskInput) => Promise<Task>
  updateTask: (pageId: string, fields: Partial<TaskInput>) => Promise<void>
  changeSource: (pageId: string, input: TaskInput) => Promise<void>
  reschedule: (pageId: string, start: string, end: string) => Promise<void>
  completeTask: (pageId: string) => Promise<void>
  notCompleted: (pageId: string) => Promise<void>
  waive: (pageId: string, category: MissCategory, reason: string) => Promise<void>
  deleteTask: (pageId: string, scope?: 'this' | 'all') => Promise<void>
  undo: () => Promise<{ ok: boolean; label?: string }>

  addTarget: (skill: SkillId, level: number, name: string) => Promise<void>
  deleteTarget: (id: string) => Promise<void>
  claimQuest: (id: string) => Promise<void>
  buyFrame: (id: string) => Promise<void>
  equipFrame: (id: string | null) => Promise<void>
  addReward: (skill: SkillId | null, level: number, name: string, imageUrl: string | null, cost?: number) => Promise<void>
  buyReward: (id: string) => Promise<void>
  deleteReward: (id: string) => Promise<void>
  setMonthlyTargets: (targets: Record<string, number>) => Promise<void>

  dequeueCelebration: (id: string) => void
  markRewardRevealed: (id: string) => Promise<void>
}

function handleDelta(delta: GameDelta | undefined, get: () => State, set: (p: Partial<State>) => void): void {
  if (!delta) return
  if (delta.levelUps.length || delta.unlockedRewards.length) {
    const cel: Celebration = {
      id: `cel_${Date.now()}_${Math.floor(performance.now())}`,
      levelUps: delta.levelUps,
      rewards: delta.unlockedRewards
    }
    set({ celebrations: [...get().celebrations, cel] })
  }
}

export const useStore = create<State>((set, get) => ({
  activeTab: 'tasks',
  view: 'week',
  rowH: DAY_ROW_H,
  focusedDate: toDateStr(new Date()),
  filterSource: 'all',
  sources: [],
  tasks: [],
  gcalEvents: [],
  gcalStatus: null,
  game: null,
  loading: false,
  celebrations: [],

  setTab: (t) => set({ activeTab: t }),
  setView: (v) => set({ view: v }),
  setRowH: (h) => set({ rowH: h }),
  setFocusedDate: (d) => set({ focusedDate: d }),
  setFilter: (f) => set({ filterSource: f }),

  loadAll: async () => {
    set({ loading: true })
    const [sources, tasks, game, gcalEvents, gcalStatus] = await Promise.all([
      window.api.sources(),
      window.api.listTasks(),
      window.api.gameState(),
      window.api.gcalEvents(),
      window.api.gcalStatus()
    ])
    set({ sources, tasks, game, gcalEvents, gcalStatus, loading: false })
  },

  reloadTasks: async () => {
    const tasks = await window.api.listTasks()
    set({ tasks })
  },

  reloadGame: async () => {
    const game = await window.api.gameState()
    set({ game })
  },

  reloadGcal: async () => {
    const [gcalEvents, gcalStatus] = await Promise.all([
      window.api.gcalEvents(),
      window.api.gcalStatus()
    ])
    set({ gcalEvents, gcalStatus })
  },

  refresh: async () => {
    await window.api.refresh()
    await get().reloadTasks()
    await get().reloadGame()
  },

  createTask: async (input) => {
    const task = await window.api.createTask(input)
    await get().reloadTasks()
    await get().reloadGame()
    return task
  },

  updateTask: async (pageId, fields) => {
    await window.api.updateTask(pageId, fields)
    await get().reloadTasks()
  },

  changeSource: async (pageId, input) => {
    await window.api.changeSource(pageId, input)
    await get().reloadTasks()
    await get().reloadGame()
  },

  reschedule: async (pageId, start, end) => {
    await window.api.reschedule(pageId, start, end)
    await get().reloadTasks()
  },

  completeTask: async (pageId) => {
    const res = (await window.api.completeTask(pageId)) as { task: Task; delta: GameDelta }
    handleDelta(res?.delta, get, set)
    await get().reloadTasks()
    await get().reloadGame()
  },

  notCompleted: async (pageId) => {
    await window.api.notCompleted(pageId)
    await get().reloadTasks()
    await get().reloadGame()
  },

  waive: async (pageId, category, reason) => {
    await window.api.waive(pageId, category, reason)
    await get().reloadTasks()
    await get().reloadGame()
  },

  deleteTask: async (pageId, scope) => {
    await window.api.deleteTask(pageId, scope)
    await get().reloadTasks()
    await get().reloadGame()
  },

  undo: async () => {
    const res = (await window.api.undo()) as { ok: boolean; label?: string }
    await get().reloadTasks()
    await get().reloadGame()
    return res
  },

  addTarget: async (skill, level, name) => {
    const game = await window.api.addTarget(skill, level, name)
    set({ game })
  },
  deleteTarget: async (id) => {
    const game = await window.api.deleteTarget(id)
    set({ game })
  },
  claimQuest: async (id) => {
    const game = await window.api.claimQuest(id)
    set({ game })
  },
  buyFrame: async (id) => {
    const game = await window.api.buyFrame(id)
    set({ game })
  },
  equipFrame: async (id) => {
    const game = await window.api.equipFrame(id)
    set({ game })
  },
  addReward: async (skill, level, name, imageUrl, cost) => {
    const game = await window.api.addReward(skill, level, name, imageUrl, cost)
    set({ game })
  },
  buyReward: async (id) => {
    const game = await window.api.buyReward(id)
    set({ game })
  },
  deleteReward: async (id) => {
    const game = await window.api.deleteReward(id)
    set({ game })
  },
  setMonthlyTargets: async (targets) => {
    const game = await window.api.setMonthlyTargets(targets)
    set({ game })
  },

  dequeueCelebration: (id) => set({ celebrations: get().celebrations.filter((c) => c.id !== id) }),
  markRewardRevealed: async (id) => {
    const game = await window.api.markRewardRevealed(id)
    set({ game })
  }
}))
