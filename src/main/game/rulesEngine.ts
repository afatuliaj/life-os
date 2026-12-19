import { getDb, save, newId, type TaskCacheRow } from '../db/store'
import {
  levelFromXp,
  skillDef,
  REWARD_PER_LEVEL,
  PENALTY_POINTS,
  SKILL_IDS,
  QUEST_POOL,
  pickQuests,
  type SkillId
} from '@shared/constants'
import { toMonthStr, isoToDateStr, todayStr, parseDateStr, toDateStr } from '@shared/date'
import type { GameState, GameDelta, Skill, Reward, MissCategory, Quest, Stats } from '@shared/types'

function nowIso(): string {
  return new Date().toISOString()
}

export function buildSkill(id: SkillId): Skill {
  const db = getDb()
  const s = db.skills[id] ?? { xp: 0, level: 1 }
  const def = skillDef(id)
  const lv = levelFromXp(s.xp)
  return {
    id,
    label: def.label,
    color: def.color,
    xp: s.xp,
    level: lv.level,
    xpIntoLevel: lv.xpIntoLevel,
    xpForNextLevel: lv.xpForNextLevel
  }
}

function allSkills(): Skill[] {
  return SKILL_IDS.map(buildSkill)
}

function emptyDelta(): GameDelta {
  const db = getDb()
  return { wallet: db.wallet, skills: allSkills(), levelUps: [], unlockedRewards: [] }
}

function ledgerHas(type: string, pageId: string): boolean {
  return getDb().ledger.some((e) => e.type === type && e.pageId === pageId)
}

// ---- streaks, quests, stats -------------------------------------------------

// Streak = consecutive completed tasks; a penalised miss breaks it, a waived miss is neutral.
function computeStreak(): { current: number; best: number } {
  const db = getDb()
  const events = [
    ...db.history.filter((h) => h.completion === 'Completed').map((h) => ({ ts: h.recordedAt, kind: 'complete' as const })),
    ...db.missReasons.map((m) => ({ ts: m.createdAt, kind: (m.outcome === 'waived' ? 'skip' : 'break') as 'skip' | 'break' }))
  ].sort((a, b) => a.ts.localeCompare(b.ts))

  let current = 0
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].kind === 'break') break
    if (events[i].kind === 'complete') current++
  }
  let best = 0
  let run = 0
  for (const e of events) {
    if (e.kind === 'break') run = 0
    else if (e.kind === 'complete') {
      run++
      if (run > best) best = run
    }
  }
  return { current, best }
}

function computeStats(): Stats {
  const db = getDb()
  const completed = db.history.filter((h) => h.completion === 'Completed')
  const missed = db.history.filter((h) => h.completion === 'Not completed')
  const denom = completed.length + missed.length
  const month = toMonthStr(new Date())
  const perSkill: Record<string, number> = {}
  for (const id of SKILL_IDS) perSkill[id] = 0
  let completedThisMonth = 0
  for (const h of completed) {
    const d = isoToDateStr(h.recordedAt)
    if (d && d.slice(0, 7) === month) completedThisMonth++
    if (h.skill && perSkill[h.skill] !== undefined) perSkill[h.skill]++
  }
  return {
    totalCompleted: completed.length,
    completionRate: denom ? completed.length / denom : 0,
    completedThisMonth,
    perSkill
  }
}

function weekKeyFor(dateStr: string): string {
  const d = parseDateStr(dateStr)
  const dow = (d.getDay() + 6) % 7 // Monday = 0
  d.setDate(d.getDate() - dow)
  return toDateStr(d)
}

function ensureQuests(): void {
  const db = getDb()
  const today = todayStr()
  const wk = weekKeyFor(today)
  let changed = false
  // Weekly quests only (5 of them). Daily quests were removed.
  if (db.quests.dailyKey !== '' || db.quests.daily.length > 0) {
    db.quests.dailyKey = ''
    db.quests.daily = []
    changed = true
  }
  if (db.quests.weeklyKey !== wk || db.quests.weekly.length !== 5) {
    db.quests.weeklyKey = wk
    // preserve claimed state for quests that carry over
    const prevClaimed = new Set(db.quests.weekly.filter((q) => q.claimed).map((q) => q.id))
    db.quests.weekly = pickQuests('weekly', wk, 5).map((t) => ({ id: t.id, claimed: prevClaimed.has(t.id) }))
    changed = true
  }
  if (changed) save()
}

function buildQuests(): Quest[] {
  const db = getDb()
  const today = db.quests.dailyKey
  const wk = db.quests.weeklyKey
  const inPeriod = (recordedAt: string, period: 'daily' | 'weekly'): boolean => {
    const d = isoToDateStr(recordedAt)
    if (!d) return false
    return period === 'daily' ? d === today : weekKeyFor(d) === wk
  }
  const progressFor = (tId: string, period: 'daily' | 'weekly'): number => {
    const t = QUEST_POOL.find((q) => q.id === tId)
    if (!t) return 0
    let n = 0
    for (const h of db.history) {
      if (h.completion !== 'Completed' || !inPeriod(h.recordedAt, period)) continue
      if (t.metric === 'complete_tasks') n += 1
      else if (t.metric === 'complete_skill' && h.skill === t.skill) n += 1
      else if (t.metric === 'earn_points') n += h.points
    }
    return n
  }
  const build = (stored: { id: string; claimed: boolean }[], period: 'daily' | 'weekly'): Quest[] =>
    stored
      .map((s) => {
        const t = QUEST_POOL.find((q) => q.id === s.id)
        if (!t) return null
        const p = progressFor(t.id, period)
        return {
          id: t.id,
          period,
          desc: t.desc,
          target: t.target,
          reward: t.reward,
          progress: Math.min(p, t.target),
          complete: p >= t.target,
          claimed: s.claimed
        }
      })
      .filter((q): q is Quest => q !== null)
  return [...build(db.quests.daily, 'daily'), ...build(db.quests.weekly, 'weekly')]
}

export function claimQuest(id: string): GameState {
  ensureQuests()
  const db = getDb()
  const quest = buildQuests().find((q) => q.id === id)
  const stored = [...db.quests.daily, ...db.quests.weekly].find((s) => s.id === id)
  if (quest && stored && quest.complete && !quest.claimed) {
    db.wallet += quest.reward
    stored.claimed = true
    db.ledger.push({
      id: newId('l'),
      ts: nowIso(),
      type: 'quest_reward',
      amount: quest.reward,
      skill: null,
      pageId: null,
      note: `Quest: ${quest.desc}`
    })
    save()
  }
  return getGameState()
}

export function getGameState(): GameState {
  const db = getDb()
  ensureQuests()
  return {
    wallet: db.wallet,
    skills: allSkills(),
    targets: db.targets,
    rewards: db.rewards,
    monthlyTargets: db.monthlyTargets,
    month: toMonthStr(new Date()),
    streak: computeStreak(),
    quests: buildQuests(),
    stats: computeStats(),
    cosmetics: db.cosmetics
  }
}

// Award XP for a completed personal task, handle level-ups + rewards + targets.
export function applyCompletion(row: TaskCacheRow): GameDelta {
  const db = getDb()
  if (row.source !== 'personal' || row.countedComplete) return emptyDelta()

  const levelUps: GameDelta['levelUps'] = []
  const unlocked: Reward[] = []

  if (row.skill && row.points > 0) {
    const s = db.skills[row.skill]
    const before = levelFromXp(s.xp).level
    s.xp += row.points
    const after = levelFromXp(s.xp).level
    s.level = after

    db.ledger.push({
      id: newId('l'),
      ts: nowIso(),
      type: 'earn_xp',
      amount: row.points,
      skill: row.skill,
      pageId: row.id,
      note: `Completed: ${row.title}`
    })

    for (let lv = before + 1; lv <= after; lv++) {
      const gain = lv * REWARD_PER_LEVEL
      db.wallet += gain
      db.ledger.push({
        id: newId('l'),
        ts: nowIso(),
        type: 'level_reward',
        amount: gain,
        skill: row.skill,
        pageId: row.id,
        note: `${skillDef(row.skill).label} reached level ${lv}`
      })
      levelUps.push({ skill: row.skill, from: lv - 1, to: lv, walletGain: gain })

      for (const r of db.rewards) {
        if (!r.claimed && r.level === lv && (r.skill === row.skill || r.skill == null)) {
          unlocked.push(r)
        }
      }
      for (const t of db.targets) {
        if (!t.achieved && t.skill === row.skill && t.level <= lv) t.achieved = true
      }
    }
  }

  row.countedComplete = true
  db.history.push({
    id: newId('h'),
    pageId: row.id,
    source: row.source,
    title: row.title,
    skill: row.skill,
    points: row.points,
    completion: 'Completed',
    start: row.start,
    recordedAt: nowIso()
  })
  save()

  return { wallet: db.wallet, skills: allSkills(), levelUps, unlockedRewards: unlocked }
}

// Reverse an award if a completed task is later un-completed (rare, but keeps state honest).
export function reverseCompletion(row: TaskCacheRow): void {
  const db = getDb()
  if (!row.countedComplete) return
  const entries = db.ledger.filter((e) => e.pageId === row.id && (e.type === 'earn_xp' || e.type === 'level_reward'))
  for (const e of entries) {
    if (e.type === 'earn_xp' && e.skill && db.skills[e.skill]) {
      db.skills[e.skill].xp = Math.max(0, db.skills[e.skill].xp - e.amount)
      db.skills[e.skill].level = levelFromXp(db.skills[e.skill].xp).level
    }
    if (e.type === 'level_reward') db.wallet -= e.amount
  }
  db.ledger = db.ledger.filter((e) => !(e.pageId === row.id && (e.type === 'earn_xp' || e.type === 'level_reward')))
  row.countedComplete = false
  save()
}

// When a task is deleted: undo any points it awarded (skill XP + wallet), then drop it
// from history so it no longer counts toward stats / quests / streak.
export function handleTaskDeletion(row: TaskCacheRow): void {
  reverseCompletion(row) // reverses XP + wallet + removes earn_xp/level_reward ledger rows
  const db = getDb()
  db.history = db.history.filter((h) => h.pageId !== row.id)
  save()
}

// Reverse an outstanding -5 "missed task" penalty for a page: refund the wallet and drop the
// penalty ledger row + missReason. Used when a penalised task is RELOCATED (its outcome resets),
// so the wallet/streak don't keep punishing a task that no longer exists as a miss. No-op if the
// page was never penalised.
export function reversePenaltyFor(pageId: string): void {
  const db = getDb()
  const penalties = db.ledger.filter((e) => e.type === 'penalty' && e.pageId === pageId)
  if (penalties.length === 0) return
  for (const p of penalties) db.wallet -= p.amount // amount is negative (-5) → refunds the wallet
  db.ledger = db.ledger.filter((e) => !(e.type === 'penalty' && e.pageId === pageId))
  db.missReasons = db.missReasons.filter((m) => m.pageId !== pageId)
  save()
}

// Apply a -5 wallet penalty for a missed personal task; log a penalised miss entry.
export function applyPenalty(row: TaskCacheRow): GameDelta {
  const db = getDb()
  if (row.source !== 'personal' || ledgerHas('penalty', row.id)) return emptyDelta()

  db.wallet += PENALTY_POINTS
  db.ledger.push({
    id: newId('l'),
    ts: nowIso(),
    type: 'penalty',
    amount: PENALTY_POINTS,
    skill: row.skill,
    pageId: row.id,
    note: `Missed: ${row.title}`
  })
  db.missReasons.push({
    id: newId('m'),
    pageId: row.id,
    taskTitle: row.title,
    date: isoToDateStr(row.start) ?? todayStr(),
    category: 'Other',
    reasonText: '(no reason given)',
    outcome: 'penalised',
    createdAt: nowIso()
  })
  db.history.push({
    id: newId('h'),
    pageId: row.id,
    source: row.source,
    title: row.title,
    skill: row.skill,
    points: row.points,
    completion: 'Not completed',
    start: row.start,
    recordedAt: nowIso()
  })
  save()
  return { wallet: db.wallet, skills: allSkills(), levelUps: [], unlockedRewards: [] }
}

// Waive a penalty with a reason + category; reverse the -5 and log it.
export function waivePenalty(pageId: string, category: MissCategory, reasonText: string): GameState {
  const db = getDb()
  const row = db.tasksCache[pageId]
  const title = row?.title ?? '(task)'

  if (ledgerHas('penalty', pageId) && !ledgerHas('waiver', pageId)) {
    db.wallet += -PENALTY_POINTS // +5 reversal
    db.ledger.push({
      id: newId('l'),
      ts: nowIso(),
      type: 'waiver',
      amount: -PENALTY_POINTS,
      skill: row?.skill ?? null,
      pageId,
      note: `Waived (${category})`
    })
  }

  // Update the most recent miss entry for this task, else push a fresh one.
  const existing = [...db.missReasons].reverse().find((m) => m.pageId === pageId)
  if (existing) {
    existing.category = category
    existing.reasonText = reasonText || existing.reasonText
    existing.outcome = 'waived'
  } else {
    db.missReasons.push({
      id: newId('m'),
      pageId,
      taskTitle: title,
      date: isoToDateStr(row?.start ?? null) ?? todayStr(),
      category,
      reasonText,
      outcome: 'waived',
      createdAt: nowIso()
    })
  }
  save()
  return getGameState()
}
