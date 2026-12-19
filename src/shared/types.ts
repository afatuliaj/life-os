// Shared domain types — used across main, preload, and renderer.
import type { SkillId, SourceId, MissCategory } from './constants'
export type { SkillId, SourceId, MissCategory }

export type Completion = 'Pending' | 'Completed' | 'Not completed' | 'Waived'

export type RecurrenceFreq = 'None' | 'Daily' | 'Weekly' | 'Weekday' | 'Monthly'

// A unified task, whichever Notion DB it came from.
export interface Task {
  id: string // notion page id
  source: SourceId
  title: string
  skill: SkillId | null // personal tasks carry a skill; company tasks usually null
  points: number
  completion: Completion
  start: string | null // ISO datetime (block start); null if undated
  end: string | null // ISO datetime (block end)
  recurrence: RecurrenceFreq
  recurrenceGroup: string | null
  lastEditedTime: string | null
  // whether the task is assigned to Alex (company tasks read the Assignee people prop;
  // personal tasks are always Alex's)
  assignedToAlex?: boolean
  // shown on the calendar/inbox: personal, or company assigned to Alex or Simplicity Group
  mine?: boolean
  // whether Notion itself marks it done (company: Status = a done state; personal: Completed)
  notionDone?: boolean
  // renderer-only marker: 'gcal' = a read-only Google Calendar meeting block
  kind?: 'gcal'
  // gcal meetings only: the video-call join URL (Meet/Zoom/Teams), if the event has one
  meetingLink?: string | null
  // local-only flags mirrored from cache
  revealedNotCompletedAt?: string | null
  autoFailed?: boolean
  deleted?: boolean
}

// Fields the create/update popup sends. Times are ISO strings.
export interface TaskInput {
  source: SourceId
  title: string
  skill: SkillId | null
  points: number
  start: string | null
  end: string | null
  recurrence?: RecurrenceFreq
}

export interface Skill {
  id: SkillId
  label: string
  color: string
  xp: number
  level: number
  xpIntoLevel: number
  xpForNextLevel: number
}

export interface Target {
  id: string
  skill: SkillId
  level: number
  name: string
  achieved: boolean
}

export interface Reward {
  id: string
  skill: SkillId | null
  level: number
  name: string
  imageUrl: string | null
  cost?: number // if set (>0), a Shop item purchasable with wallet points
  claimed: boolean
  revealed: boolean
}

export interface LedgerEntry {
  id: string
  ts: string
  type: 'earn_xp' | 'level_reward' | 'penalty' | 'waiver' | 'reward_spend' | 'quest_reward' | 'manual'
  amount: number
  skill: SkillId | null
  pageId: string | null
  note: string
}

export interface Quest {
  id: string
  period: 'daily' | 'weekly'
  desc: string
  target: number
  reward: number
  progress: number // computed for the current period
  complete: boolean // progress >= target
  claimed: boolean
}

export interface Stats {
  totalCompleted: number
  completionRate: number // 0..1 over tasks with a recorded outcome
  completedThisMonth: number
  perSkill: Record<string, number> // completed count per skill
}

export interface Cosmetics {
  owned: string[]
  equipped: string | null
}

export interface MissReason {
  id: string
  pageId: string | null
  taskTitle: string
  date: string
  category: MissCategory
  reasonText: string
  outcome: 'waived' | 'penalised'
  createdAt: string
}

export interface MonthlyQuota {
  skill: SkillId
  quota: number
}

export interface GameState {
  wallet: number
  skills: Skill[]
  targets: Target[]
  rewards: Reward[]
  monthlyTargets: Record<string, number> // skillId -> quota
  month: string // yyyy-MM currently being shown
  streak: { current: number; best: number }
  quests: Quest[]
  stats: Stats
  cosmetics: Cosmetics
}

// Emitted after a completion so the UI can celebrate.
export interface GameDelta {
  wallet: number
  skills: Skill[]
  levelUps: { skill: SkillId; from: number; to: number; walletGain: number }[]
  unlockedRewards: Reward[]
}

// Config info safe to send to the renderer (never the token).
export interface SourceInfo {
  id: SourceId
  label: string
  configured: boolean
}

// A read-only Google Calendar event (a "busy block" on the calendar).
export interface CalEvent {
  id: string
  title: string
  start: string // ISO datetime
  end: string // ISO datetime
  allDay: boolean
  meetingLink?: string | null // video-call join URL (Meet/Zoom/Teams), if any
}

export interface GcalStatus {
  connected: boolean
  email: string | null
  error: string | null
}
