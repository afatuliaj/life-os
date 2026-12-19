// Shared constants — safe for both main and renderer. No secrets, no Node-only imports.

// The four gamified skills — these carry XP, the radar axes and the progress bars.
export type SkillId = 'intellect' | 'physical' | 'family' | 'money'

export interface SkillDef {
  id: SkillId
  label: string
  color: string // muted categorical palette — used ONLY for skill identity (radar/dots/lines)
  note?: string
}

// The 4 gamified skills. Colours are a restrained, muted categorical set reserved
// strictly for skill identity, per the brand exception — four well-separated hues.
export const SKILLS: SkillDef[] = [
  { id: 'intellect', label: 'Intellect', color: '#6E0066', note: 'Reading, study' },
  { id: 'physical', label: 'Physical', color: '#1134a6', note: 'Gym, padel, walks' },
  { id: 'family', label: 'Family', color: '#D4AF37' },
  { id: 'money', label: 'Money', color: '#006E0F' }
]

export const SKILL_IDS: SkillId[] = SKILLS.map((s) => s.id)

export function skillDef(id: SkillId): SkillDef {
  return SKILLS.find((s) => s.id === id) ?? SKILLS[0]
}

export const SKILL_ABBR: Record<SkillId, string> = {
  intellect: 'INT',
  physical: 'PHY',
  family: 'FAM',
  money: 'MON'
}

// Task sources
export type SourceId = 'company' | 'personal'

// ---- Task categories (the 6 chips in the new-task popup) --------------------
// Six categories drive both the skill (for the 4 gamified ones) AND the Notion
// source: Simplicity → the company DB, everything else → the personal DB.
// Simplicity and Other are ungamified buckets (no points/XP, not on the radar/bars).
export type TaskCategory = SkillId | 'simplicity' | 'other'

export interface CategoryDef {
  id: TaskCategory
  label: string
  color: string
  source: SourceId
  skill: SkillId | null
  gamified: boolean
}

export const CATEGORIES: CategoryDef[] = [
  { id: 'intellect', label: 'Intellect', color: '#6E0066', source: 'personal', skill: 'intellect', gamified: true },
  { id: 'physical', label: 'Physical', color: '#1134a6', source: 'personal', skill: 'physical', gamified: true },
  { id: 'family', label: 'Family', color: '#D4AF37', source: 'personal', skill: 'family', gamified: true },
  { id: 'money', label: 'Money', color: '#006E0F', source: 'personal', skill: 'money', gamified: true },
  { id: 'other', label: 'Other', color: '#F97316', source: 'personal', skill: null, gamified: false },
  { id: 'simplicity', label: 'Simplicity', color: '#64748B', source: 'company', skill: null, gamified: false }
]

export function categoryDef(id: TaskCategory): CategoryDef {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0]
}

// Derive which category a stored task belongs to, from its source + skill.
export function categoryFromTask(source: SourceId, skill: SkillId | null): TaskCategory {
  if (source === 'company') return 'simplicity'
  if (skill) return skill
  return 'other'
}

// ---- Title keyword → auto category + points ---------------------------------
export interface KeywordRule {
  keyword: string
  category: TaskCategory
  points: number
}

export const KEYWORD_RULES: KeywordRule[] = [
  { keyword: 'gym', category: 'physical', points: 10 },
  { keyword: 'padel', category: 'physical', points: 10 },
  { keyword: 'walk', category: 'physical', points: 5 },
  { keyword: 'read', category: 'intellect', points: 10 }
]

// Match a title against the keyword rules (whole word, case-insensitive).
export function matchKeyword(title: string): { category: TaskCategory; points: number } | null {
  for (const r of KEYWORD_RULES) {
    if (new RegExp(`\\b${r.keyword}\\b`, 'i').test(title)) {
      return { category: r.category, points: r.points }
    }
  }
  return null
}

// Gamification tuning (see plan "Gamification rules")
export const PENALTY_POINTS = -5 // wallet hit per missed personal task
export const REWARD_PER_LEVEL = 100 // wallet credit = level * REWARD_PER_LEVEL on level up
export const AUTO_FAIL_DAYS = 7 // pending personal task auto-fails after this many days
export const RECURRENCE_HORIZON_DAYS = 56 // generate recurring instances 8 weeks ahead
export const MIN_TASK_POINTS = 5

// Calendar day window: the full 24 hours, 00:00 -> 24:00
export const DAY_START_HOUR = 0
export const DAY_BLOCK_COUNT = 24
export const DAY_END_HOUR = DAY_START_HOUR + DAY_BLOCK_COUNT // 24
// Week/day view opens zoomed to this hour at the top, showing the rest of the day below it
// (earlier hours remain above — scroll up to reach them).
export const DAY_DEFAULT_START_HOUR = 9

// Level curve: xp to go from level L to L+1 = 100 * L.
// Cumulative xp required to REACH level L = 100 * L*(L-1)/2.
export function totalXpForLevel(level: number): number {
  const L = Math.max(1, Math.floor(level))
  return (100 * L * (L - 1)) / 2
}

export function levelFromXp(xp: number): {
  level: number
  xpIntoLevel: number
  xpForNextLevel: number
} {
  let level = 1
  while (xp >= totalXpForLevel(level + 1)) level++
  const base = totalXpForLevel(level)
  const next = totalXpForLevel(level + 1)
  return {
    level,
    xpIntoLevel: xp - base,
    xpForNextLevel: next - base
  }
}

// Reason categories for a missed task
export const MISS_CATEGORIES = [
  'Illness',
  'Emergency',
  'Overbooked',
  'Weather',
  'Rescheduled',
  'Other'
] as const
export type MissCategory = (typeof MISS_CATEGORIES)[number]

// Suggested default points for a task given its duration in hours.
export function suggestedPoints(durationHours: number): number {
  return Math.max(MIN_TASK_POINTS, Math.round(durationHours * 10))
}

// ---- Quests -----------------------------------------------------------------
export type QuestMetric = 'complete_tasks' | 'complete_skill' | 'earn_points'

export interface QuestTemplate {
  id: string
  period: 'daily' | 'weekly'
  metric: QuestMetric
  skill?: SkillId
  target: number
  reward: number // wallet points on claim
  desc: string
}

export const QUEST_POOL: QuestTemplate[] = [
  // daily
  { id: 'd_tasks3', period: 'daily', metric: 'complete_tasks', target: 3, reward: 50, desc: 'Complete 3 tasks today' },
  { id: 'd_tasks5', period: 'daily', metric: 'complete_tasks', target: 5, reward: 100, desc: 'Complete 5 tasks today' },
  { id: 'd_points30', period: 'daily', metric: 'earn_points', target: 30, reward: 40, desc: 'Earn 30 points today' },
  { id: 'd_phys1', period: 'daily', metric: 'complete_skill', skill: 'physical', target: 1, reward: 30, desc: 'Do 1 Physical task today' },
  { id: 'd_int1', period: 'daily', metric: 'complete_skill', skill: 'intellect', target: 1, reward: 30, desc: 'Do 1 Intellect task today' },
  { id: 'd_fam1', period: 'daily', metric: 'complete_skill', skill: 'family', target: 1, reward: 30, desc: 'Do 1 Family task today' },
  { id: 'd_money1', period: 'daily', metric: 'complete_skill', skill: 'money', target: 1, reward: 30, desc: 'Do 1 Money task today' },
  // weekly
  { id: 'w_tasks15', period: 'weekly', metric: 'complete_tasks', target: 15, reward: 300, desc: 'Complete 15 tasks this week' },
  { id: 'w_tasks25', period: 'weekly', metric: 'complete_tasks', target: 25, reward: 550, desc: 'Complete 25 tasks this week' },
  { id: 'w_points200', period: 'weekly', metric: 'earn_points', target: 200, reward: 250, desc: 'Earn 200 points this week' },
  { id: 'w_points400', period: 'weekly', metric: 'earn_points', target: 400, reward: 500, desc: 'Earn 400 points this week' },
  { id: 'w_phys5', period: 'weekly', metric: 'complete_skill', skill: 'physical', target: 5, reward: 200, desc: 'Do 5 Physical tasks this week' },
  { id: 'w_int4', period: 'weekly', metric: 'complete_skill', skill: 'intellect', target: 4, reward: 180, desc: 'Do 4 Intellect tasks this week' },
  { id: 'w_fam3', period: 'weekly', metric: 'complete_skill', skill: 'family', target: 3, reward: 160, desc: 'Do 3 Family tasks this week' },
  { id: 'w_money3', period: 'weekly', metric: 'complete_skill', skill: 'money', target: 3, reward: 180, desc: 'Do 3 Money tasks this week' }
]

// Deterministic string hash (stable across runs — no Math.random).
export function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// Pick N distinct templates for a period, seeded by the period key (stable within the period).
export function pickQuests(period: 'daily' | 'weekly', key: string, n: number): QuestTemplate[] {
  const pool = QUEST_POOL.filter((q) => q.period === period)
  const order = pool
    .map((q, i) => ({ q, r: hashStr(`${key}:${q.id}:${i}`) }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.q)
  return order.slice(0, Math.min(n, order.length))
}

// ---- Avatar frame cosmetics (bought with points, equipped on the profile frame) ----
export interface FrameCosmetic {
  id: string
  name: string
  cost: number
  main: string
  dark: string
  light: string
}

export const FRAME_COSMETICS: FrameCosmetic[] = [
  { id: 'fuchsia', name: 'Fuchsia', cost: 800, main: '#E879F9', dark: '#A21CAF', light: '#FAE8FF' },
  { id: 'emerald', name: 'Emerald', cost: 800, main: '#34D399', dark: '#047857', light: '#D1FAE5' },
  { id: 'crimson', name: 'Crimson', cost: 1200, main: '#FB7185', dark: '#9F1239', light: '#FFE4E6' },
  { id: 'obsidian', name: 'Obsidian', cost: 1500, main: '#64748B', dark: '#0F172A', light: '#CBD5E1' },
  { id: 'royal', name: 'Royal', cost: 2500, main: '#818CF8', dark: '#3730A3', light: '#E0E7FF' }
]

export function frameCosmetic(id: string | null | undefined): FrameCosmetic | null {
  return FRAME_COSMETICS.find((c) => c.id === id) ?? null
}

// Motivational quotes for the level-up celebration.
export const QUOTES: { text: string; author: string }[] = [
  { text: 'Victorious warriors win first and then go to war.', author: 'Sun Tzu' },
  { text: 'Opportunities multiply as they are seized.', author: 'Sun Tzu' },
  { text: 'The successful warrior is the average man, with laser-like focus.', author: 'Bruce Lee' },
  { text: 'Be stubborn on vision but flexible on details.', author: 'Jeff Bezos' },
  { text: 'A brand is what people say about you when you are not in the room.', author: 'Jeff Bezos' },
  { text: 'The beginning is the most important part of the work.', author: 'Plato' },
  { text: 'Excellence is not a gift, but a skill that takes practice.', author: 'Plato' },
  { text: 'We are what we repeatedly do. Excellence, then, is a habit.', author: 'Aristotle' },
  { text: 'Discipline equals freedom.', author: 'Jocko Willink' },
  { text: 'It does not matter how slowly you go as long as you do not stop.', author: 'Confucius' }
]
