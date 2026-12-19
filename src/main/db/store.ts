// JSON document store persisted to Electron userData.
// Pure JS (no native modules). Structured behind this module so the storage
// engine could be swapped for SQLite later without touching callers.
import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { SKILL_IDS, levelFromXp } from '@shared/constants'
import type {
  SkillId,
  Completion,
  RecurrenceFreq,
  SourceId,
  LedgerEntry,
  Target,
  Reward,
  MissReason
} from '@shared/types'

export interface TaskCacheRow {
  id: string
  source: SourceId
  title: string
  skill: SkillId | null
  points: number
  completion: Completion
  start: string | null
  end: string | null
  recurrence: RecurrenceFreq
  recurrenceGroup: string | null
  lastEditedTime: string | null
  assignedToAlex: boolean
  mine: boolean
  notionDone: boolean
  revealedNotCompletedAt: string | null
  autoFailed: boolean
  countedComplete: boolean // guard: XP already awarded for this completion
  deleted: boolean
  syncedAt: string
}

export interface HistoryEntry {
  id: string
  pageId: string | null
  source: SourceId
  title: string
  skill: SkillId | null
  points: number
  completion: Completion
  start: string | null
  recordedAt: string
}

export interface OutboxEntry {
  id: string
  source: SourceId
  op: 'create' | 'update' | 'archive'
  pageId: string | null
  payload: unknown
  createdAt: string
  tries: number
}

export interface DbShape {
  meta: {
    schemaVersion: number
    lastReconcileDate: string | null
    cursors: Record<string, string> // sourceId -> max last_edited_time seen
    dailySong: { date: string; index: number } | null
    settings: {
      musicFolder: string | null
      autostart: boolean
    }
  }
  tasksCache: Record<string, TaskCacheRow>
  skills: Record<string, { xp: number; level: number }>
  wallet: number
  ledger: LedgerEntry[]
  targets: Target[]
  rewards: Reward[]
  monthlyTargets: Record<string, number> // skillId -> quota points
  missReasons: MissReason[]
  history: HistoryEntry[]
  outbox: OutboxEntry[]
  quests: {
    dailyKey: string
    weeklyKey: string
    daily: { id: string; claimed: boolean }[]
    weekly: { id: string; claimed: boolean }[]
  }
  cosmetics: { owned: string[]; equipped: string | null }
}

const SCHEMA_VERSION = 2

// v1 → v2: the seven old skills collapse into four. Body-related skills fold into
// "Physical"; the rest carry across. Used to migrate stored XP and every embedded
// skill reference. Idempotent: already-v2 ids map to themselves.
const OLD_TO_NEW_SKILL: Record<string, SkillId> = {
  strength: 'physical',
  fitness: 'physical',
  health: 'physical',
  mental: 'physical',
  intellect: 'intellect',
  family: 'family',
  money: 'money'
}

function remapSkillId(id: string | null | undefined): SkillId | null {
  if (!id) return null
  if ((SKILL_IDS as string[]).includes(id)) return id as SkillId
  return OLD_TO_NEW_SKILL[id] ?? null
}

function emptyDb(): DbShape {
  const skills: DbShape['skills'] = {}
  for (const id of SKILL_IDS) skills[id] = { xp: 0, level: 1 }
  const monthlyTargets: Record<string, number> = {}
  for (const id of SKILL_IDS) monthlyTargets[id] = 0
  return {
    meta: {
      schemaVersion: SCHEMA_VERSION,
      lastReconcileDate: null,
      cursors: {},
      dailySong: null,
      settings: { musicFolder: null, autostart: true }
    },
    tasksCache: {},
    skills,
    wallet: 0,
    ledger: [],
    targets: [],
    rewards: [],
    monthlyTargets,
    missReasons: [],
    history: [],
    outbox: [],
    quests: { dailyKey: '', weeklyKey: '', daily: [], weekly: [] },
    cosmetics: { owned: [], equipped: null }
  }
}

let db: DbShape | null = null
let dbPath = ''

export function initStore(): void {
  dbPath = join(app.getPath('userData'), 'life-os-data.json')
  if (existsSync(dbPath)) {
    try {
      const raw = readFileSync(dbPath, 'utf-8')
      db = migrate(JSON.parse(raw) as DbShape)
    } catch (err) {
      console.error('[store] failed to read db, starting fresh:', err)
      db = emptyDb()
    }
  } else {
    db = emptyDb()
    save()
  }
}

function migrate(loaded: DbShape): DbShape {
  const base = emptyDb()

  // Fold skill XP into the new 4-skill set (idempotent once on v2).
  const foldedSkills: DbShape['skills'] = {}
  for (const id of SKILL_IDS) foldedSkills[id] = { xp: 0, level: 1 }
  for (const [oldId, val] of Object.entries(loaded.skills ?? {})) {
    const nid = remapSkillId(oldId)
    if (nid) foldedSkills[nid].xp += val?.xp ?? 0
  }
  for (const id of SKILL_IDS) foldedSkills[id].level = levelFromXp(foldedSkills[id].xp).level

  // Fold monthly targets the same way.
  const foldedMonthly: Record<string, number> = {}
  for (const id of SKILL_IDS) foldedMonthly[id] = 0
  for (const [oldId, q] of Object.entries(loaded.monthlyTargets ?? {})) {
    const nid = remapSkillId(oldId)
    if (nid) foldedMonthly[nid] += q ?? 0
  }

  // Shallow merge so new fields get defaults; keep existing data.
  const merged: DbShape = {
    ...base,
    ...loaded,
    meta: { ...base.meta, ...loaded.meta, settings: { ...base.meta.settings, ...loaded.meta?.settings } },
    skills: foldedSkills,
    monthlyTargets: foldedMonthly
  }

  // Remap skill references embedded in cached rows and logs so nothing points at a dead id.
  for (const row of Object.values(merged.tasksCache ?? {})) row.skill = remapSkillId(row.skill)
  for (const e of merged.ledger ?? []) e.skill = remapSkillId(e.skill)
  for (const h of merged.history ?? []) h.skill = remapSkillId(h.skill)
  for (const t of merged.targets ?? []) {
    const n = remapSkillId(t.skill)
    if (n) t.skill = n
  }
  for (const r of merged.rewards ?? []) r.skill = remapSkillId(r.skill)

  merged.meta.schemaVersion = SCHEMA_VERSION
  return merged
}

export function getDb(): DbShape {
  if (!db) throw new Error('store not initialised — call initStore() first')
  return db
}

// Replace the whole in-memory store (used by undo to restore a snapshot) and persist.
export function setDb(next: DbShape): void {
  db = next
  save()
}

export function save(): void {
  if (!db) return
  const dir = dirname(dbPath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const tmp = dbPath + '.tmp'
  writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf-8')
  renameSync(tmp, dbPath)
}

// Small id helper (no external dep). Deterministic-enough for local rows.
let idCounter = 0
export function newId(prefix = 'id'): string {
  idCounter += 1
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`
}
