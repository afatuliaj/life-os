// Read-only Google Calendar events.list across the account's visible calendars
// (the connected account's own calendar plus any selected shared/secondary calendars,
// e.g. team@example.com), excluding holiday/birthday/week-number noise.
import type { CalEvent } from '@shared/types'
import { getAccessToken } from './oauth'

// Pull the video-call join URL out of a Google Calendar event, in priority order:
// 1) hangoutLink (Google Meet), 2) a conferenceData video entry point (Meet/Zoom/Teams),
// 3) the first meeting-provider URL found in the location or description.
const MEETING_URL_RE =
  /https?:\/\/[^\s<>"')]*(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|whereby\.com|meet\.jit\.si|webex\.com|gotomeeting\.com)[^\s<>"')]*/i
function extractMeetingLink(it: any): string | null {
  if (typeof it.hangoutLink === 'string' && it.hangoutLink) return it.hangoutLink
  const eps: any[] = it.conferenceData?.entryPoints ?? []
  const video = eps.find((e) => e?.entryPointType === 'video' && typeof e.uri === 'string')
  if (video?.uri) return video.uri
  for (const field of [it.location, it.description]) {
    if (typeof field === 'string') {
      const m = field.match(MEETING_URL_RE)
      if (m) return m[0]
    }
  }
  return null
}

// Google's auto-generated resource calendars we never want to show (holidays, birthdays,
// week numbers) — matched on their calendar id.
const NOISE_CAL_RE = /#(holiday|contacts|weeknum)@/i

// Which calendars to read: the connected account's own (primary) calendar plus any that the
// user has ticked as visible in Google Calendar (`selected`), minus the noise calendars.
// Falls back to just the primary calendar if the list can't be fetched.
async function listVisibleCalendarIds(token: string): Promise<string[]> {
  try {
    const res = await fetch(
      'https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250',
      { headers: { Authorization: `Bearer ${token}` } }
    )
    if (!res.ok) throw new Error(`calendarList ${res.status}`)
    const j: any = await res.json()
    const ids: string[] = (j.items ?? [])
      .filter(
        (c: any) => !c.deleted && (c.primary || (c.selected && !NOISE_CAL_RE.test(c.id ?? '')))
      )
      .map((c: any) => c.id)
      .filter(Boolean)
    return ids.length ? ids : ['primary']
  } catch (err) {
    console.error('[gcal] calendarList failed, using primary only:', (err as Error)?.message)
    return ['primary']
  }
}

// Events from a single calendar, mapped to CalEvent (+ the iCalUID used to dedupe the same
// meeting appearing on more than one calendar).
async function eventsForCalendar(
  token: string,
  calId: string,
  timeMin: string,
  timeMax: string
): Promise<{ ev: CalEvent; uid: string }[]> {
  const params = new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250'
  })
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
    calId
  )}/events?${params.toString()}`
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`events.list ${calId} ${res.status}: ${detail.slice(0, 200)}`)
  }

  const j: any = await res.json()
  const out: { ev: CalEvent; uid: string }[] = []
  for (const it of j.items ?? []) {
    if (it.status === 'cancelled') continue
    // skip events the user has explicitly declined (not a real block)
    const me = (it.attendees ?? []).find((a: any) => a.self)
    if (me?.responseStatus === 'declined') continue
    // skip events marked "free" (transparent) — they are not busy blocks
    if (it.transparency === 'transparent') continue

    const allDay = !!it.start?.date
    const start = it.start?.dateTime ?? (it.start?.date ? `${it.start.date}T00:00:00` : null)
    const end = it.end?.dateTime ?? (it.end?.date ? `${it.end.date}T00:00:00` : null)
    if (!start || !end) continue

    out.push({
      ev: {
        id: it.id,
        title: (it.summary ?? '(busy)').trim() || '(busy)',
        start,
        end,
        allDay,
        meetingLink: extractMeetingLink(it)
      },
      // dedupe key: the same meeting invited onto two visible calendars shares an iCalUID AND a
      // start, while each occurrence of a RECURRING series shares the iCalUID but has a distinct
      // start — so key on both to merge cross-calendar copies without collapsing recurrences.
      uid: `${it.iCalUID || it.id}|${start}`
    })
  }
  return out
}

export async function listEvents(timeMin: string, timeMax: string): Promise<CalEvent[]> {
  const token = await getAccessToken()
  if (!token) return []

  const calIds = await listVisibleCalendarIds(token)
  const results = await Promise.all(
    calIds.map((id) =>
      eventsForCalendar(token, id, timeMin, timeMax).catch((err) => {
        console.error('[gcal] calendar read failed:', id, (err as Error)?.message)
        return [] as { ev: CalEvent; uid: string }[]
      })
    )
  )

  // Dedupe the same meeting that lives on more than one visible calendar (same iCalUID).
  const seen = new Set<string>()
  const out: CalEvent[] = []
  for (const { ev, uid } of results.flat()) {
    if (seen.has(uid)) continue
    seen.add(uid)
    out.push(ev)
  }
  return out
}

// The primary calendar id equals the account email — used to show which account is connected.
export async function primaryEmail(): Promise<string | null> {
  const token = await getAccessToken()
  if (!token) return null
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary', {
    headers: { Authorization: `Bearer ${token}` }
  })
  if (!res.ok) return null
  const j: any = await res.json()
  return j.id ?? null
}
