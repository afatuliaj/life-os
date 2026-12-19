import type { BrowserWindow } from 'electron'
import { getDb, save } from '../db/store'
import { getSyncEngine } from '../notion/syncEngine'
import { getSource } from '../notion/sources'
import { taskInputToProps } from '../notion/mapper'
import { applyPenalty } from '../game/rulesEngine'
import { AUTO_FAIL_DAYS } from '@shared/constants'
import { todayStr, toDateStr, parseDateStr, addDays, isoToDateStr, daysBetween } from '@shared/date'

function dateHash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

function ensureDailySong(): void {
  const db = getDb()
  const today = todayStr()
  if (db.meta.dailySong?.date !== today) {
    db.meta.dailySong = { date: today, index: dateHash(today) }
  }
}

// Idempotent per-day rollover: reveal the not-completed button, auto-fail + penalise
// pending personal tasks older than AUTO_FAIL_DAYS. Guarded so replays are no-ops.
export async function runDailyRollover(d: string): Promise<void> {
  const db = getDb()
  const engine = getSyncEngine()

  for (const row of Object.values(db.tasksCache)) {
    if (row.deleted) continue
    if (row.completion !== 'Pending') continue
    const taskDate = isoToDateStr(row.start)
    if (!taskDate) continue

    if (taskDate < d && !row.revealedNotCompletedAt) {
      row.revealedNotCompletedAt = d
    }

    if (row.source === 'personal' && !row.autoFailed) {
      const age = daysBetween(taskDate, d)
      if (age >= AUTO_FAIL_DAYS) {
        row.completion = 'Not completed'
        row.autoFailed = true
        applyPenalty(row) // idempotent via ledger guard
        const src = getSource('personal')
        const schema = engine?.schema('personal')
        if (src && schema?.completionProp) {
          try {
            await src.client.updatePage(row.id, taskInputToProps({ completion: 'Not completed' }, schema))
          } catch (err) {
            console.warn('[reconcile] Notion write on auto-fail failed:', err)
          }
        }
      }
    }
  }
  save()
}

// Replay every day the app/PC was off, then advance the marker.
export async function runReconcile(getWin: () => BrowserWindow | null): Promise<void> {
  const db = getDb()
  const today = todayStr()
  const last = db.meta.lastReconcileDate

  const days: string[] = []
  let cur = last ? addDays(parseDateStr(last), 1) : parseDateStr(today)
  let guard = 0
  while (toDateStr(cur) <= today && guard < 400) {
    days.push(toDateStr(cur))
    cur = addDays(cur, 1)
    guard++
  }
  for (const d of days) {
    await runDailyRollover(d)
  }

  db.meta.lastReconcileDate = today
  ensureDailySong()
  save()

  const win = getWin()
  if (win && !win.isDestroyed()) {
    win.webContents.send('game:updated', {})
    win.webContents.send('sync:updated', { changed: [] })
  }
}
