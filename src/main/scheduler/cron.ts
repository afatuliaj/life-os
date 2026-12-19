import type { BrowserWindow } from 'electron'
import cron from 'node-cron'
import { runReconcile } from './reconcile'
import { getSyncEngine } from '../notion/syncEngine'
import { refreshGcalAndEmit } from '../gcal'

let started = false

export function startScheduler(getWin: () => BrowserWindow | null): void {
  if (started) return
  started = true

  // Nightly rollover at 00:01 local: reveal buttons, auto-fail, quota reset, song seed.
  cron.schedule(
    '1 0 * * *',
    () => {
      runReconcile(getWin).catch((err) => console.error('[cron] rollover failed:', err))
    },
    { timezone: 'Europe/London' }
  )

  // Poll Notion for external edits. Engine decides cadence; we tick every 60s.
  cron.schedule('* * * * *', () => {
    getSyncEngine()
      ?.poll(getWin)
      .catch((err) => console.error('[cron] poll failed:', err))
  })

  // Refresh Google Calendar events every 5 minutes.
  cron.schedule('*/5 * * * *', () => {
    refreshGcalAndEmit(getWin).catch((err) => console.error('[cron] gcal refresh failed:', err))
  })
}
