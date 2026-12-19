import type { BrowserWindow } from 'electron'
import type { DbSchema } from './client'
import { getSources, getSource, sourcesConfigured, type NotionSource } from './sources'
import { getAlexUserId } from '../config/env'
import { pageToTask, taskInputToProps } from './mapper'
import { getDb, save, newId, type TaskCacheRow } from '../db/store'
import { applyCompletion, applyPenalty, reverseCompletion, handleTaskDeletion, reversePenaltyFor, getGameState } from '../game/rulesEngine'
import { beginUndo, performUndo } from '../undo'
import { SKILLS, RECURRENCE_HORIZON_DAYS } from '@shared/constants'

// Status names treated as "done" — used to pick a to-do status when undoing a company complete.
const DONE_STATUS_NAMES = new Set(['done', 'complete', 'completed', 'shipped', 'closed', 'archived', 'finished'])
function firstTodoStatus(schema: DbSchema): string | null {
  const p = schema.statusProp ? schema.raw[schema.statusProp] : null
  if (!p) return null
  const opts: any[] = p.status?.options ?? p.select?.options ?? []
  return opts.map((o) => o.name).find((n: string) => !DONE_STATUS_NAMES.has(String(n).toLowerCase())) ?? null
}
import { addDays } from '@shared/date'
import type {
  Task,
  TaskInput,
  Completion,
  SourceId,
  GameDelta,
  RecurrenceFreq
} from '@shared/types'

function nowIso(): string {
  return new Date().toISOString()
}

function rowToTask(row: TaskCacheRow): Task {
  return {
    id: row.id,
    source: row.source,
    title: row.title,
    skill: row.skill,
    points: row.points,
    completion: row.completion,
    start: row.start,
    end: row.end,
    recurrence: row.recurrence,
    recurrenceGroup: row.recurrenceGroup,
    lastEditedTime: row.lastEditedTime,
    assignedToAlex: row.assignedToAlex,
    mine: row.mine,
    notionDone: row.notionDone,
    revealedNotCompletedAt: row.revealedNotCompletedAt,
    autoFailed: row.autoFailed,
    deleted: row.deleted
  }
}

function upsertRow(task: Task): TaskCacheRow {
  const db = getDb()
  const existing = db.tasksCache[task.id]
  // Company DB has no Completion property, so its completion is app-local: preserve it
  // across refreshes rather than letting Notion reset it to Pending.
  const completion =
    task.source === 'company' && existing && existing.completion !== 'Pending'
      ? existing.completion
      : task.completion
  const row: TaskCacheRow = {
    id: task.id,
    source: task.source,
    title: task.title,
    skill: task.skill,
    points: task.points,
    completion,
    start: task.start,
    end: task.end,
    recurrence: task.recurrence,
    recurrenceGroup: task.recurrenceGroup,
    lastEditedTime: task.lastEditedTime,
    assignedToAlex: task.assignedToAlex ?? true,
    mine: task.mine ?? true,
    notionDone: task.notionDone ?? false,
    // preserve local-only flags across syncs
    revealedNotCompletedAt: existing?.revealedNotCompletedAt ?? null,
    autoFailed: existing?.autoFailed ?? false,
    countedComplete: existing?.countedComplete ?? false,
    deleted: false,
    syncedAt: nowIso()
  }
  db.tasksCache[task.id] = row
  return row
}

class SyncEngine {
  private schemas: Partial<Record<SourceId, DbSchema>> = {}
  private pollTicks = 0

  async init(): Promise<void> {
    if (!sourcesConfigured()) {
      console.warn('[sync] NOTION_API_KEY not set — running without Notion')
      return
    }
    for (const src of getSources()) {
      try {
        this.schemas[src.id] = await src.client.getSchema(src.dbId)
      } catch (err) {
        console.error(`[sync] schema load failed for ${src.id}:`, err)
      }
    }
  }

  schema(id: SourceId): DbSchema | undefined {
    return this.schemas[id]
  }

  // ---- provisioning (M2): make sure the personal DB has the gamification columns ----
  async provisionPersonal(): Promise<void> {
    const src = getSource('personal')
    if (!src) return
    let schema = this.schemas.personal ?? (await src.client.getSchema(src.dbId))
    const have = new Set(Object.keys(schema.raw).map((k) => k.toLowerCase()))
    const toAdd: Record<string, any> = {}

    if (!schema.dueProp) toAdd['Due Date'] = { date: {} }
    if (!have.has('skill')) {
      toAdd['Skill'] = { select: { options: SKILLS.map((s) => ({ name: s.label })) } }
    }
    if (!have.has('points')) toAdd['Points'] = { number: {} }
    if (!have.has('completion')) {
      toAdd['Completion'] = {
        select: {
          options: [
            { name: 'Pending' },
            { name: 'Completed' },
            { name: 'Not completed' },
            { name: 'Waived' }
          ]
        }
      }
    }
    if (!have.has('recurrence')) {
      toAdd['Recurrence'] = {
        select: {
          options: [
            { name: 'None' },
            { name: 'Daily' },
            { name: 'Weekly' },
            { name: 'Weekday' },
            { name: 'Monthly' }
          ]
        }
      }
    }
    if (!have.has('recurrence group')) toAdd['Recurrence Group'] = { rich_text: {} }

    if (Object.keys(toAdd).length) {
      await src.client.ensureProperties(src.dbId, toAdd)
    }
    // refresh schema after provisioning
    this.schemas.personal = await src.client.getSchema(src.dbId)
  }

  // ---- reads (M1) ----
  async refreshAll(getWin?: () => BrowserWindow | null): Promise<string[]> {
    if (!sourcesConfigured()) return []
    const changed: string[] = []
    for (const src of getSources()) {
      const schema = this.schemas[src.id] ?? (await src.client.getSchema(src.dbId).catch(() => undefined))
      if (!schema) continue
      this.schemas[src.id] = schema
      try {
        const pages = await src.client.query(src.dbId)
        const seen = new Set<string>()
        let maxEdited = getDb().meta.cursors[src.id] ?? ''
        for (const page of pages) {
          if (page.archived) continue
          const task = pageToTask(page, schema, src)
          upsertRow(task)
          seen.add(task.id)
          changed.push(task.id)
          if (task.lastEditedTime && task.lastEditedTime > maxEdited) maxEdited = task.lastEditedTime
        }
        // deletion sweep: rows from this source not seen are archived/gone
        const db = getDb()
        for (const [id, row] of Object.entries(db.tasksCache)) {
          if (row.source === src.id && !seen.has(id)) row.deleted = true
        }
        if (maxEdited) db.meta.cursors[src.id] = maxEdited
      } catch (err) {
        console.error(`[sync] refresh failed for ${src.id}:`, err)
      }
    }
    save()
    this.emit(getWin, changed)
    return changed
  }

  listTasks(): Task[] {
    const db = getDb()
    return Object.values(db.tasksCache)
      .filter((r) => !r.deleted)
      .map(rowToTask)
  }

  // ---- writes (M2) ----
  async createTask(input: TaskInput): Promise<Task> {
    const src = getSource(input.source)
    if (!src) throw new Error(`unknown source ${input.source}`)
    const schema = this.schemas[input.source]
    if (!schema) throw new Error(`no schema for ${input.source}`)

    const recurrence: RecurrenceFreq = input.recurrence ?? 'None'
    const group = recurrence !== 'None' ? newId('rg') : null

    const props = taskInputToProps(
      {
        title: input.title,
        start: input.start,
        end: input.end,
        skill: input.skill,
        points: input.points,
        completion: 'Pending',
        recurrence,
        recurrenceGroup: group
      },
      schema
    )
    // Assign company tasks to Alex so they appear in Alex-filtered Notion views.
    if (input.source === 'company' && schema.assigneeProp) {
      props[schema.assigneeProp] = { people: [{ id: getAlexUserId() }] }
    }
    const commit = beginUndo('Create task')
    const page = await src.client.createPage(src.dbId, props)
    const task = pageToTask(page, schema, src)
    upsertRow(task)
    save()

    if (recurrence !== 'None' && input.start) {
      await this.generateRecurrence(src, schema, input, recurrence, group!)
    }
    // undo = archive the created page(s) (all instances if it was a recurring create)
    commit(async () => {
      const ids = group
        ? Object.values(getDb().tasksCache).filter((r) => r.recurrenceGroup === group).map((r) => r.id)
        : [page.id]
      for (const id of ids) {
        try {
          await src.client.archivePage(id)
        } catch (err) {
          console.error('[undo] archive failed:', err)
        }
      }
    })
    return task
  }

  private async generateRecurrence(
    src: NotionSource,
    schema: DbSchema,
    input: TaskInput,
    freq: RecurrenceFreq,
    group: string
  ): Promise<void> {
    if (!input.start) return
    const start = new Date(input.start)
    const end = input.end ? new Date(input.end) : null
    const horizon = addDays(new Date(), RECURRENCE_HORIZON_DAYS)

    const step = (d: Date): Date => {
      const r = new Date(d)
      if (freq === 'Daily') r.setDate(r.getDate() + 1)
      else if (freq === 'Weekly') r.setDate(r.getDate() + 7)
      else if (freq === 'Weekday') r.setDate(r.getDate() + 1)
      else if (freq === 'Monthly') r.setMonth(r.getMonth() + 1)
      return r
    }

    let cur = step(start)
    let curEnd = end ? step(end) : null
    let guard = 0
    while (cur <= horizon && guard < 400) {
      guard++
      const isWeekend = cur.getDay() === 0 || cur.getDay() === 6
      if (!(freq === 'Weekday' && isWeekend)) {
        const props = taskInputToProps(
          {
            title: input.title,
            start: cur.toISOString(),
            end: curEnd ? curEnd.toISOString() : null,
            skill: input.skill,
            points: input.points,
            completion: 'Pending',
            recurrence: freq,
            recurrenceGroup: group
          },
          schema
        )
        try {
          const page = await src.client.createPage(src.dbId, props)
          upsertRow(pageToTask(page, schema, src))
        } catch (err) {
          console.error('[sync] recurrence instance failed:', err)
        }
      }
      cur = step(cur)
      if (curEnd) curEnd = step(curEnd)
    }
    save()
  }

  async updateTask(pageId: string, fields: Partial<TaskInput>): Promise<Task> {
    const db = getDb()
    const row = db.tasksCache[pageId]
    if (!row) throw new Error(`unknown task ${pageId}`)
    const src = getSource(row.source)!
    const schema = this.schemas[row.source]!
    // capture the pre-edit values of exactly the fields being changed, to write back on undo
    const oldFields: Partial<TaskInput> = {}
    for (const k of ['title', 'skill', 'points', 'start', 'end', 'recurrence', 'completion'] as const) {
      if (k in fields) (oldFields as any)[k] = (row as any)[k]
    }
    const commit = beginUndo('Edit task')
    const props = taskInputToProps(fields, schema)
    const page = await src.client.updatePage(pageId, props)
    const task = pageToTask(page, schema, src)
    upsertRow(task)
    save()
    commit(async () => {
      try {
        await src.client.updatePage(pageId, taskInputToProps(oldFields, schema))
      } catch (err) {
        console.error('[undo] restore fields failed:', err)
      }
    })
    return task
  }

  // Re-tag a task to a category in the OTHER Notion database (personal <-> company). Notion can't
  // move a page between databases, so this creates a fresh page in the target DB and archives the old
  // one. Title / time / recurrence-label are preserved; completion resets to Pending; any game points
  // the old (personal) task had awarded are reversed. One undo step archives the new page + unarchives
  // the old one (and the local snapshot restores the row + points).
  async changeSource(pageId: string, input: TaskInput): Promise<Task> {
    const db = getDb()
    const oldRow = db.tasksCache[pageId]
    if (!oldRow) throw new Error(`unknown task ${pageId}`)
    const oldSrc = getSource(oldRow.source)!
    const targetSrc = getSource(input.source)
    const targetSchema = this.schemas[input.source]
    if (!targetSrc || !targetSchema) throw new Error(`target source ${input.source} not configured`)

    // 1) create the moved task in the target DB. A moved task is a single detached instance:
    //    recurrence is dropped (recurrence 'None', no group, no series) so it never shows a
    //    misleading repeat label without generated instances.
    const props = taskInputToProps(
      {
        title: input.title,
        start: input.start,
        end: input.end,
        skill: input.skill,
        points: input.points,
        completion: 'Pending',
        recurrence: 'None',
        recurrenceGroup: null
      },
      targetSchema
    )
    if (input.source === 'company' && targetSchema.assigneeProp) {
      props[targetSchema.assigneeProp] = { people: [{ id: getAlexUserId() }] }
    }
    const page = await targetSrc.client.createPage(targetSrc.dbId, props)

    // 2) archive the old page. If that fails, roll back the just-created page so we never leave a
    //    duplicate across the two databases, and surface the error (no local state touched yet).
    try {
      await oldSrc.client.archivePage(pageId)
    } catch (err) {
      try {
        await targetSrc.client.archivePage(page.id)
      } catch (rollbackErr) {
        console.error('[sync] changeSource rollback archive failed:', rollbackErr)
      }
      throw new Error('Could not move the task: archiving the original failed. Nothing was changed.')
    }

    // 3) both Notion writes succeeded — snapshot for undo, then update local state:
    //    add the new row, reverse the old task's game footprint (XP + any -5 miss penalty), delete it.
    const commit = beginUndo('Change task category')
    const task = pageToTask(page, targetSchema, targetSrc)
    upsertRow(task)
    handleTaskDeletion(oldRow) // reverse awarded XP/wallet + strip from stats/quest history
    reversePenaltyFor(oldRow.id) // refund a -5 miss penalty (the task is relocated, not kept as a miss)
    oldRow.deleted = true
    save()

    commit(async () => {
      try {
        await targetSrc.client.archivePage(page.id)
      } catch (err) {
        console.error('[undo] changeSource archive new failed:', err)
      }
      try {
        await oldSrc.client.unarchivePage(pageId)
      } catch (err) {
        console.error('[undo] changeSource unarchive old failed:', err)
      }
    })
    return task
  }

  async reschedule(pageId: string, start: string, end: string): Promise<Task> {
    return this.updateTask(pageId, { start, end })
  }

  async completeTask(pageId: string): Promise<{ task: Task; delta: GameDelta }> {
    const db = getDb()
    const row = db.tasksCache[pageId]
    if (!row) throw new Error(`unknown task ${pageId}`)
    const src = getSource(row.source)!
    const schema = this.schemas[row.source]!
    const prevCompletion = row.completion
    const commit = beginUndo('Complete task')

    row.completion = 'Completed'
    if (row.source === 'personal' && schema.completionProp) {
      await src.client.updatePage(pageId, taskInputToProps({ completion: 'Completed' }, schema))
    } else if (row.source === 'company' && schema.statusProp) {
      try {
        await src.client.updatePage(pageId, {
          [schema.statusProp]: { [schema.statusType ?? 'status']: { name: 'Done' } }
        })
      } catch (err) {
        console.warn('[sync] company status=Done failed (option may not exist):', err)
      }
    }

    let delta: GameDelta = { wallet: db.wallet, skills: getGameState().skills, levelUps: [], unlockedRewards: [] }
    if (row.source === 'personal') delta = applyCompletion(row)
    save()
    // undo = un-complete in Notion (the local snapshot restore handles the XP/wallet reversal)
    commit(async () => {
      try {
        if (row.source === 'personal' && schema.completionProp) {
          await src.client.updatePage(pageId, taskInputToProps({ completion: prevCompletion }, schema))
        } else if (row.source === 'company' && schema.statusProp) {
          const todo = firstTodoStatus(schema)
          if (todo) {
            await src.client.updatePage(pageId, {
              [schema.statusProp]: { [schema.statusType ?? 'status']: { name: todo } }
            })
          }
        }
      } catch (err) {
        console.error('[undo] un-complete failed:', err)
      }
    })
    return { task: rowToTask(row), delta }
  }

  async markNotCompleted(pageId: string): Promise<{ task: Task; delta: GameDelta }> {
    const db = getDb()
    const row = db.tasksCache[pageId]
    if (!row) throw new Error(`unknown task ${pageId}`)
    const src = getSource(row.source)!
    const schema = this.schemas[row.source]!
    const prevCompletion = row.completion
    const commit = beginUndo('Mark not completed')

    row.completion = 'Not completed'
    if (row.source === 'personal' && schema.completionProp) {
      await src.client.updatePage(pageId, taskInputToProps({ completion: 'Not completed' }, schema))
    }
    let delta: GameDelta = { wallet: db.wallet, skills: getGameState().skills, levelUps: [], unlockedRewards: [] }
    if (row.source === 'personal') delta = applyPenalty(row)
    save()
    commit(async () => {
      try {
        if (row.source === 'personal' && schema.completionProp) {
          await src.client.updatePage(pageId, taskInputToProps({ completion: prevCompletion }, schema))
        }
      } catch (err) {
        console.error('[undo] un-mark failed:', err)
      }
    })
    return { task: rowToTask(row), delta }
  }

  async setWaived(pageId: string): Promise<void> {
    const db = getDb()
    const row = db.tasksCache[pageId]
    if (!row) return
    const src = getSource(row.source)!
    const schema = this.schemas[row.source]!
    row.completion = 'Waived'
    if (row.source === 'personal' && schema.completionProp) {
      await src.client.updatePage(pageId, taskInputToProps({ completion: 'Waived' }, schema))
    }
    save()
  }

  async deleteTask(pageId: string, scope: 'this' | 'all' = 'this'): Promise<void> {
    const db = getDb()
    const row = db.tasksCache[pageId]
    if (!row) return
    const src = getSource(row.source)!

    const targets: TaskCacheRow[] = [row]
    if (scope === 'all' && row.recurrenceGroup) {
      for (const r of Object.values(db.tasksCache)) {
        if (r.recurrenceGroup === row.recurrenceGroup && r.id !== row.id) targets.push(r)
      }
    }
    const ids = targets.map((t) => t.id)
    const commit = beginUndo('Delete task')
    for (const t of targets) {
      try {
        await src.client.archivePage(t.id)
      } catch (err) {
        console.error('[sync] archive failed:', err)
      }
      // reverse any points this task awarded and remove it from stats/quest history
      handleTaskDeletion(t)
      t.deleted = true
    }
    save()
    // undo = restore the archived page(s) in Notion (the snapshot restore brings the row +
    // any reversed points back locally)
    commit(async () => {
      for (const id of ids) {
        try {
          await src.client.unarchivePage(id)
        } catch (err) {
          console.error('[undo] unarchive failed:', err)
        }
      }
    })
  }

  // Undo the most recent user action (delete/create/edit/move/complete/…).
  async undo(): Promise<{ ok: boolean; label?: string }> {
    return performUndo()
  }

  // ---- poll (M3) ----
  async poll(getWin: () => BrowserWindow | null): Promise<void> {
    if (!sourcesConfigured()) return
    this.pollTicks++
    // full sweep every 10 ticks to catch deletions
    if (this.pollTicks % 10 === 0) {
      await this.refreshAll(getWin)
      return
    }
    const db = getDb()
    const changed: string[] = []
    for (const src of getSources()) {
      const schema = this.schemas[src.id]
      if (!schema) continue
      const cursor = db.meta.cursors[src.id]
      if (!cursor) continue
      try {
        const filter = {
          timestamp: 'last_edited_time',
          last_edited_time: { on_or_after: cursor }
        }
        const pages = await src.client.query(src.dbId, filter)
        let maxEdited = cursor
        for (const page of pages) {
          if (page.archived) {
            if (db.tasksCache[page.id]) db.tasksCache[page.id].deleted = true
            continue
          }
          const task = pageToTask(page, schema, src)
          const prev = db.tasksCache[task.id]
          if (!prev || prev.lastEditedTime !== task.lastEditedTime) {
            upsertRow(task)
            changed.push(task.id)
          }
          if (task.lastEditedTime && task.lastEditedTime > maxEdited) maxEdited = task.lastEditedTime
        }
        db.meta.cursors[src.id] = maxEdited
      } catch (err) {
        console.error(`[sync] poll failed for ${src.id}:`, err)
      }
    }
    if (changed.length) {
      save()
      this.emit(getWin, changed)
    }
  }

  private emit(getWin: (() => BrowserWindow | null) | undefined, changed: string[]): void {
    if (!getWin) return
    const win = getWin()
    if (win && !win.isDestroyed()) win.webContents.send('sync:updated', { changed })
  }
}

let engine: SyncEngine | null = null

export function getSyncEngine(): SyncEngine | null {
  return engine
}

export async function initSyncEngine(): Promise<SyncEngine> {
  engine = new SyncEngine()
  await engine.init()
  return engine
}
