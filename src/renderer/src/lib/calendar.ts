import type { Task, CalEvent } from '@shared/types'
import { DAY_START_HOUR, DAY_BLOCK_COUNT, DAY_END_HOUR, DAY_DEFAULT_START_HOUR } from '@shared/constants'
import { toDateStr, isoToDateStr } from '@shared/date'

export { DAY_START_HOUR, DAY_BLOCK_COUNT, DAY_END_HOUR, DAY_DEFAULT_START_HOUR }

// ---- week/day grid geometry + 15-min snapping -------------------------------
export const DAY_ROW_H = 42 // px per hour row in the week/day grid (24 rows fit the body)
export const DAY_TOTAL = DAY_ROW_H * DAY_BLOCK_COUNT
export const TIME_SNAP = 0.25 // hours = 15 minutes

export function snapHour(h: number): number {
  return Math.round(h / TIME_SNAP) * TIME_SNAP
}

// A client Y inside a day column's rect → a snapped absolute hour (e.g. 9.25).
export function hourFromColY(rect: DOMRect, clientY: number): number {
  const frac = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
  return snapHour(DAY_START_HOUR + frac * DAY_BLOCK_COUNT)
}

// The day column + snapped hour under a screen point (for drops). Columns carry data-daycol.
export function dropTargetAt(clientX: number, clientY: number): { dateStr: string; hour: number } | null {
  const el = document.elementFromPoint(clientX, clientY) as HTMLElement | null
  const col = el?.closest('[data-daycol]') as HTMLElement | null
  const dateStr = col?.getAttribute('data-daycol')
  if (!col || !dateStr) return null
  return { dateStr, hour: hourFromColY(col.getBoundingClientRect(), clientY) }
}

// The month-view day cell date under a screen point (for month drag-and-drop). Cells carry data-daycell.
export function dropDateAt(clientX: number, clientY: number): string | null {
  const el = document.elementFromPoint(clientX, clientY) as HTMLElement | null
  const cell = el?.closest('[data-daycell]') as HTMLElement | null
  return cell?.getAttribute('data-daycell') ?? null
}

// True if the screen point is over the "No date" inbox (drop a task here to un-schedule it).
export function isUndatedDrop(clientX: number, clientY: number): boolean {
  const el = document.elementFromPoint(clientX, clientY) as HTMLElement | null
  return !!el?.closest('[data-undated-drop]')
}

// Move a task to a new date, keeping its time-of-day (and duration). Date-only tasks stay date-only.
export function shiftTaskToDate(task: Task, newDateStr: string): { start: string; end: string | null } | null {
  if (!task.start) return null
  if (task.start.includes('T')) {
    const s = new Date(task.start)
    const [y, m, d] = newDateStr.split('-').map(Number)
    const ns = new Date(y, m - 1, d, s.getHours(), s.getMinutes(), s.getSeconds(), 0)
    let end: string | null = null
    if (task.end) end = new Date(ns.getTime() + (new Date(task.end).getTime() - s.getTime())).toISOString()
    return { start: ns.toISOString(), end }
  }
  return { start: newDateStr, end: null } // date-only task
}

// Fractional hour (e.g. 9.25) → ISO datetime on the given date.
export function hourToIso(dateStr: string, hour: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const clamped = Math.max(0, Math.min(23.75, hour))
  const hh = Math.floor(clamped)
  const mm = Math.round((clamped - hh) * 60)
  return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString()
}

// Fractional hour → "HH:MM".
export function hourMinLabel(hour: number): string {
  const hh = Math.floor(hour) % 24
  const mm = Math.round((hour - Math.floor(hour)) * 60)
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

// 6-week grid (42 cells) covering the month containing `focusedDate`, Monday-first.
export function monthGrid(focusedDate: string): Date[] {
  const d = new Date(focusedDate)
  const first = new Date(d.getFullYear(), d.getMonth(), 1)
  const dow = (first.getDay() + 6) % 7 // Monday = 0
  const start = new Date(first)
  start.setDate(first.getDate() - dow)
  const days: Date[] = []
  for (let i = 0; i < 42; i++) {
    const c = new Date(start)
    c.setDate(start.getDate() + i)
    days.push(c)
  }
  return days
}

export function weekGrid(focusedDate: string): Date[] {
  const d = new Date(focusedDate)
  const dow = (d.getDay() + 6) % 7
  const start = new Date(d)
  start.setDate(d.getDate() - dow)
  const days: Date[] = []
  for (let i = 0; i < 7; i++) {
    const c = new Date(start)
    c.setDate(start.getDate() + i)
    days.push(c)
  }
  return days
}

export function monthsOfYear(focusedDate: string): Date[] {
  const y = new Date(focusedDate).getFullYear()
  return Array.from({ length: 12 }, (_, m) => new Date(y, m, 1))
}

export function quarterDays(focusedDate: string): Date[] {
  const d = new Date(focusedDate)
  const q = Math.floor(d.getMonth() / 3)
  const start = new Date(d.getFullYear(), q * 3, 1)
  const end = new Date(d.getFullYear(), q * 3 + 3, 0)
  const days: Date[] = []
  const c = new Date(start)
  while (c <= end) {
    days.push(new Date(c))
    c.setDate(c.getDate() + 1)
  }
  return days
}

export function tasksOnDate(tasks: Task[], dateStr: string): Task[] {
  return tasks
    .filter((t) => isoToDateStr(t.start) === dateStr)
    .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''))
}

export function tasksInMonth(tasks: Task[], year: number, month: number): Task[] {
  return tasks.filter((t) => {
    if (!t.start) return false
    const d = new Date(t.start)
    return d.getFullYear() === year && d.getMonth() === month
  })
}

// Convert a block index (0..17) on a given date to an ISO datetime.
export function blockToIso(dateStr: string, block: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const hour = DAY_START_HOUR + block
  const date = new Date(y, m - 1, d, hour, 0, 0, 0)
  return date.toISOString()
}

// Given a task's ISO start/end, return the fractional block position within the day window.
export function taskBlockRange(task: Task): { top: number; height: number } | null {
  if (!task.start) return null
  const s = new Date(task.start)
  const e = task.end ? new Date(task.end) : new Date(s.getTime() + 3600000)
  const startHour = s.getHours() + s.getMinutes() / 60
  const endHour = e.getHours() + e.getMinutes() / 60 || startHour + 1
  const top = Math.max(0, (startHour - DAY_START_HOUR) / DAY_BLOCK_COUNT)
  const bottom = Math.min(1, (endHour - DAY_START_HOUR) / DAY_BLOCK_COUNT)
  // small floor so a short (e.g. 15-min) event isn't inflated into the next block
  return { top, height: Math.max(0.006, bottom - top) }
}

export function hourLabel(block: number): string {
  const h = DAY_START_HOUR + block
  const hh = h % 24
  return `${String(hh).padStart(2, '0')}:00`
}

export function timeLabel(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function taskTimeLabel(task: Task): string {
  if (!task.start) return ''
  if (!task.start.includes('T')) return '' // date-only = all-day, no time shown
  const s = timeLabel(task.start)
  const e = task.end ? timeLabel(task.end) : ''
  return e ? `${s} - ${e}` : s
}

export function isToday(d: Date): boolean {
  return toDateStr(d) === toDateStr(new Date())
}

export function sameMonth(d: Date, focusedDate: string): boolean {
  return d.getMonth() === new Date(focusedDate).getMonth()
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

export const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function isTimed(t: Task): boolean {
  return !!t.start && t.start.includes('T')
}

// Drop company (Notion) tasks that duplicate a Google Calendar meeting on the same day
// (same normalised title) — many meetings live in both, causing double blocks.
function normTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export function dedupeCompanyVsGcal(tasks: Task[], gcalEvents: CalEvent[]): Task[] {
  const keys = new Set<string>()
  for (const e of gcalEvents) {
    const d = isoToDateStr(e.start)
    if (d) keys.add(`${d}|${normTitle(e.title)}`)
  }
  return tasks.filter((t) => {
    if (t.source !== 'company' || t.kind === 'gcal' || !t.start) return true
    const d = isoToDateStr(t.start)
    return !d || !keys.has(`${d}|${normTitle(t.title)}`)
  })
}

// A task whose end (or start) is already in the past — rendered dimmer, Google-Calendar style.
export function isPastTask(t: Task): boolean {
  const end = t.end ?? t.start
  if (!end) return false
  return new Date(end).getTime() < Date.now()
}

// ---- Google Calendar events → calendar blocks -------------------------------
// A read-only meeting rendered as a Task-shaped block (dark grey, no game controls).
export function gcalToTask(ev: CalEvent): Task {
  return {
    id: `gcal_${ev.id}`,
    source: 'company',
    title: ev.title,
    skill: null,
    points: 0,
    completion: 'Pending',
    start: ev.start,
    end: ev.end,
    recurrence: 'None',
    recurrenceGroup: null,
    lastEditedTime: null,
    kind: 'gcal',
    meetingLink: ev.meetingLink ?? null
  }
}

export function gcalTimedOnDate(events: CalEvent[], dateStr: string): CalEvent[] {
  return events.filter((e) => !e.allDay && isoToDateStr(e.start) === dateStr)
}

export function gcalAllDayOnDate(events: CalEvent[], dateStr: string): CalEvent[] {
  return events.filter((e) => {
    if (!e.allDay) return false
    const s = isoToDateStr(e.start)
    const en = isoToDateStr(e.end)
    return !!s && !!en && s <= dateStr && dateStr < en
  })
}

// A busy time interval (fractional local hours) that auto-slotting must avoid.
export interface Interval {
  start: number
  end: number
}

function toHour(iso: string): number {
  const d = new Date(iso)
  return d.getHours() + d.getMinutes() / 60
}

// Busy intervals for a day: gcal timed events + already-timed tasks.
export function busyIntervals(gcalEvents: CalEvent[], timedTasks: Task[], dateStr: string): Interval[] {
  const out: Interval[] = []
  for (const e of gcalTimedOnDate(gcalEvents, dateStr)) {
    out.push({ start: toHour(e.start), end: toHour(e.end) })
  }
  for (const t of timedTasks) {
    if (!t.start) continue
    out.push({ start: toHour(t.start), end: t.end ? toHour(t.end) : toHour(t.start) + 1 })
  }
  return out
}

// Client-work keywords → scheduled in the morning; everything else in the afternoon.
const CLIENT_KEYWORDS = [
  'proposal', 'model', 'design', 'deck', 'review', 'whitepaper', 'tokenomics', 'audit',
  'figma', 'redesign', 'pitch', 'gtm', 'narrative', 'landscape', 'client', 'onboard',
  'strategy', 'research', 'analysis', 'report'
]

function isClientWork(t: Task): boolean {
  const s = t.title.toLowerCase()
  return CLIENT_KEYWORDS.some((k) => s.includes(k))
}

function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end
}

// Earliest 2h window at/after `fromHour` that clears every occupied interval.
function findFreeSlot(fromHour: number, dur: number, occupied: Interval[]): number {
  const latest = DAY_END_HOUR - dur
  for (let h = Math.max(DAY_START_HOUR, fromHour); h <= latest; h += 0.5) {
    const cand = { start: h, end: h + dur }
    if (!occupied.some((o) => overlaps(cand, o))) return h
  }
  return Math.min(fromHour, latest) // no gap left: fall back to requested start
}

// Give date-only (company) tasks a sensible 2-hour slot for the time grid, non-overlapping —
// and skipping any `busy` blocks (Google Calendar meetings + already-timed tasks).
// Client work → from 10:00; everything else → from 14:00. Display only.
export function computeCompanySlots(tasks: Task[], dateStr: string, busy: Interval[] = []): Task[] {
  const [y, m, d] = dateStr.split('-').map(Number)
  const iso = (hour: number): string => {
    const hh = Math.min(23, Math.floor(hour))
    const mm = Math.round((hour - Math.floor(hour)) * 60)
    return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString()
  }
  const occupied: Interval[] = busy.map((b) => ({ ...b }))
  const client = tasks.filter(isClientWork).sort((a, b) => a.title.localeCompare(b.title))
  const other = tasks.filter((t) => !isClientWork(t)).sort((a, b) => a.title.localeCompare(b.title))
  const DUR = 2

  const out: Task[] = []
  for (const t of client) {
    const h = findFreeSlot(10, DUR, occupied)
    occupied.push({ start: h, end: h + DUR })
    out.push({ ...t, start: iso(h), end: iso(h + DUR) })
  }
  for (const t of other) {
    const h = findFreeSlot(14, DUR, occupied)
    occupied.push({ start: h, end: h + DUR })
    out.push({ ...t, start: iso(h), end: iso(h + DUR) })
  }
  return out
}
