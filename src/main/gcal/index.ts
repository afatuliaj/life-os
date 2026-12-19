// Google Calendar service: caches a rolling window of events and refreshes on a poll.
import type { BrowserWindow } from 'electron'
import type { CalEvent, GcalStatus } from '@shared/types'
import { listEvents, primaryEmail } from './calendar'
import { loadToken } from './oauth'

let cache: CalEvent[] = []
let connectedEmail: string | null = null
let lastError: string | null = null

export function gcalConfigured(): boolean {
  return !!loadToken()?.refresh_token
}

// Pull a wide window (past 2 weeks → next 6 weeks) so week/month views are covered.
export async function refreshGcal(): Promise<CalEvent[]> {
  if (!gcalConfigured()) {
    cache = []
    connectedEmail = null
    return cache
  }
  const now = Date.now()
  const min = new Date(now - 14 * 86_400_000).toISOString()
  const max = new Date(now + 45 * 86_400_000).toISOString()
  try {
    cache = await listEvents(min, max)
    lastError = null
    if (!connectedEmail) connectedEmail = loadToken()?.email ?? (await primaryEmail().catch(() => null))
  } catch (err) {
    lastError = (err as Error)?.message ?? String(err)
    console.error('[gcal] refresh failed:', lastError)
  }
  return cache
}

export async function refreshGcalAndEmit(getWin: () => BrowserWindow | null): Promise<void> {
  await refreshGcal()
  const win = getWin()
  if (win && !win.isDestroyed()) win.webContents.send('gcal:updated', { events: cache })
}

export function getGcalEvents(): CalEvent[] {
  return cache
}

export function getGcalStatus(): GcalStatus {
  return { connected: gcalConfigured(), email: connectedEmail, error: lastError }
}
