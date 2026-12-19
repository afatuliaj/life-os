import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Task, CalEvent } from '@shared/types'
import { useStore, MIN_ROW_H, MAX_ROW_H } from '../../store/useStore'
import { useUi } from '../../store/useUi'
import EventItem from './EventItem'
import {
  weekGrid,
  tasksOnDate,
  isToday,
  hourLabel,
  taskBlockRange,
  isTimed,
  computeCompanySlots,
  gcalToTask,
  gcalTimedOnDate,
  gcalAllDayOnDate,
  busyIntervals,
  WEEKDAY_NAMES,
  MONTH_NAMES,
  DAY_BLOCK_COUNT,
  DAY_START_HOUR,
  DAY_END_HOUR,
  DAY_DEFAULT_START_HOUR,
  TIME_SNAP,
  snapHour,
  hourFromColY,
  hourToIso,
  isUndatedDrop
} from '../../lib/calendar'
import { toDateStr } from '@shared/date'

const GUTTER = 56

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n))
}

interface Laid {
  task: Task
  lane: number
  cols: number
}

function layoutDay(events: Task[]): Laid[] {
  const items = events
    .filter((e) => e.start)
    .map((e) => {
      const s = new Date(e.start!).getTime()
      const en = e.end ? new Date(e.end).getTime() : s + 3600000
      return { e, s, en, lane: 0, cols: 1 }
    })
    .sort((a, b) => a.s - b.s || a.en - b.en)

  let i = 0
  while (i < items.length) {
    let j = i + 1
    let clusterEnd = items[i].en
    const cluster = [items[i]]
    while (j < items.length && items[j].s < clusterEnd) {
      cluster.push(items[j])
      clusterEnd = Math.max(clusterEnd, items[j].en)
      j++
    }
    const laneEnds: number[] = []
    for (const it of cluster) {
      let placed = false
      for (let k = 0; k < laneEnds.length; k++) {
        if (laneEnds[k] <= it.s) {
          laneEnds[k] = it.en
          it.lane = k
          placed = true
          break
        }
      }
      if (!placed) {
        it.lane = laneEnds.length
        laneEnds.push(it.en)
      }
    }
    for (const it of cluster) it.cols = laneEnds.length
    i = j
  }
  return items.map((it) => ({ task: it.e, lane: it.lane, cols: it.cols }))
}

function nowFraction(): number | null {
  const n = new Date()
  const h = n.getHours() + n.getMinutes() / 60
  const f = (h - DAY_START_HOUR) / DAY_BLOCK_COUNT
  return f >= 0 && f <= 1 ? f : null
}

// A timed task block that can be dragged to move (change time / day) and resized from
// the bottom edge to change duration. Non-gcal tasks only. A plain click opens the editor.
function TimedBlock({
  task,
  style,
  compact,
  fallbackDate,
  rowH
}: {
  task: Task
  style: React.CSSProperties
  compact: boolean
  fallbackDate: string
  rowH: number
}): JSX.Element {
  const openEditTask = useUi((s) => s.openEditTask)
  const setDraggingTask = useUi((s) => s.setDraggingTask)
  const updateTask = useStore((s) => s.updateTask)
  const rootRef = useRef<HTMLDivElement>(null)

  const startDate = task.start ? new Date(task.start) : new Date()
  const endDate = task.end ? new Date(task.end) : new Date(startDate.getTime() + 3600000)
  const sHour = startDate.getHours() + startDate.getMinutes() / 60
  const eHour = endDate.getHours() + endDate.getMinutes() / 60
  const dur = Math.max(TIME_SNAP, eHour - sHour)

  // grab = pixels from the block's top to where it was grabbed (keeps the grab point aligned).
  // The original block stays in place (dimmed) while a floating ghost follows the cursor — so
  // elementFromPoint on drop always sees the day column beneath the cursor (even another day).
  // resize = drag the bottom edge (change end); resizeTop = drag the top edge (change start).
  const drag = useRef<{ mode: 'move' | 'resize' | 'resizeTop'; x: number; y: number; grab: number; moved: boolean } | null>(null)
  // Google-Calendar-style drag: the original block dims in place and a full-size copy of the
  // block (`preview`) follows the cursor, snapping to the day column + 15-min time under it.
  // `ghost` is a small fallback label shown only when the cursor is off the grid (e.g. over
  // the "No date" inbox).
  const [preview, setPreview] = useState<
    { left: number; width: number; top: number; height: number; task: Task } | null
  >(null)
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null)
  const [resizePx, setResizePx] = useState<number | null>(null)
  // top-edge resize live preview: the top moves + the height shrinks/grows, bottom edge stays put.
  const [topResize, setTopResize] = useState<{ top: number; height: number } | null>(null)
  const [active, setActive] = useState(false)

  useEffect(() => {
    if (!active) return
    const move = (e: PointerEvent): void => {
      const d = drag.current
      if (!d) return
      if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) {
        d.moved = true
        if (d.mode === 'move') setDraggingTask(true)
      }
      if (!d.moved) return
      if (d.mode === 'move') {
        // snap a full-size preview to the day column + time under the cursor (Google style)
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
        const col = el?.closest('[data-daycol]') as HTMLElement | null
        if (col) {
          const rect = col.getBoundingClientRect()
          const ns = clamp(hourFromColY(rect, e.clientY - d.grab), DAY_START_HOUR, DAY_END_HOUR - dur)
          const date = col.getAttribute('data-daycol') ?? fallbackDate
          setPreview({
            left: rect.left + 2,
            width: rect.width - 4,
            top: rect.top + (ns - DAY_START_HOUR) * rowH,
            height: Math.max(11, dur * rowH - 1),
            task: { ...task, start: hourToIso(date, ns), end: hourToIso(date, ns + dur) }
          })
          setGhost(null)
        } else {
          // off the grid (e.g. over the "No date" inbox) — show the small label instead
          setGhost({ x: e.clientX, y: e.clientY })
          setPreview(null)
        }
      } else if (d.mode === 'resize') {
        setResizePx(Math.max(TIME_SNAP, snapHour(dur + (e.clientY - d.y) / rowH)) * rowH)
      } else {
        // resizeTop: move the start (keep the end). Clamp so start stays in-day and leaves ≥15 min.
        const dH = clamp(
          snapHour((e.clientY - d.y) / rowH),
          DAY_START_HOUR - sHour,
          eHour - TIME_SNAP - sHour
        )
        setTopResize({ top: (sHour - DAY_START_HOUR + dH) * rowH, height: (dur - dH) * rowH })
      }
    }
    const up = (e: PointerEvent): void => {
      const d = drag.current
      drag.current = null
      setGhost(null)
      setPreview(null)
      setResizePx(null)
      setTopResize(null)
      setActive(false)
      setDraggingTask(false)
      if (!d) return
      if (!d.moved) {
        openEditTask(task)
        return
      }
      if (d.mode === 'move') {
        // dropped on the "No date" inbox → un-schedule the task
        if (isUndatedDrop(e.clientX, e.clientY)) {
          updateTask(task.id, { start: null, end: null })
          return
        }
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
        const col = el?.closest('[data-daycol]') as HTMLElement | null
        const date = col?.getAttribute('data-daycol') ?? fallbackDate
        const ns = col
          ? clamp(hourFromColY(col.getBoundingClientRect(), e.clientY - d.grab), DAY_START_HOUR, DAY_END_HOUR - dur)
          : clamp(sHour + snapHour((e.clientY - d.y) / rowH), DAY_START_HOUR, DAY_END_HOUR - dur)
        updateTask(task.id, { start: hourToIso(date, ns), end: hourToIso(date, ns + dur) })
      } else if (d.mode === 'resize') {
        const ne = clamp(eHour + snapHour((e.clientY - d.y) / rowH), sHour + TIME_SNAP, DAY_END_HOUR)
        updateTask(task.id, { start: task.start!, end: hourToIso(fallbackDate, ne) })
      } else {
        // resizeTop: new start (keep the end fixed), snapped and clamped to leave ≥15 min
        const ns = clamp(sHour + snapHour((e.clientY - d.y) / rowH), DAY_START_HOUR, eHour - TIME_SNAP)
        updateTask(task.id, {
          start: hourToIso(fallbackDate, ns),
          end: task.end ?? hourToIso(fallbackDate, eHour)
        })
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [active])

  const begin = (mode: 'move' | 'resize' | 'resizeTop') => (e: React.PointerEvent): void => {
    if (e.button !== 0) return
    e.stopPropagation()
    const top = rootRef.current?.getBoundingClientRect().top ?? e.clientY
    drag.current = { mode, x: e.clientX, y: e.clientY, grab: e.clientY - top, moved: false }
    setActive(true)
  }

  const live: React.CSSProperties = { ...style }
  if (ghost || preview) live.opacity = 0.4 // fade the original in place while dragging a copy
  if (resizePx != null) live.height = resizePx
  if (topResize != null) {
    live.top = topResize.top
    live.height = topResize.height
  }

  return (
    <div
      ref={rootRef}
      className="pointer-events-auto absolute touch-none select-none"
      style={live}
      onPointerDown={begin('move')}
      title="Drag to move (any day) · drag the top or bottom edge to resize"
    >
      <EventItem task={task} variant="block" compact={compact} managed />
      {/* top-edge resize handle — omitted on very short blocks so they stay drag-movable */}
      {!compact && (
        <div
          onPointerDown={begin('resizeTop')}
          className="absolute inset-x-0 top-0 h-2 cursor-ns-resize"
        />
      )}
      <div
        onPointerDown={begin('resize')}
        className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
      />
      {/* full-size grid-snapped copy that follows the cursor (like dragging in Google Calendar) */}
      {preview && (
        <div
          className="pointer-events-none fixed z-50 rounded-lg shadow-2xl ring-1 ring-black/10"
          style={{ left: preview.left, top: preview.top, width: preview.width, height: preview.height }}
        >
          <EventItem task={preview.task} variant="block" compact={preview.height < 40} managed />
        </div>
      )}
      {/* small fallback label when the cursor is off the grid (e.g. over the inbox) */}
      {ghost && (
        <div
          className="pointer-events-none fixed z-50 max-w-[220px] truncate rounded-lg border border-teal-400/60 bg-white px-2.5 py-1.5 text-[12px] font-medium text-slate-700 shadow-xl"
          style={{ left: ghost.x + 12, top: ghost.y + 12 }}
        >
          {task.title}
        </div>
      )}
    </div>
  )
}

// personal timed blocks + Google Calendar meetings + company date-only tasks given
// smart slots that avoid the meetings and already-timed work.
function dayBlocks(tasks: Task[], gcalEvents: CalEvent[], dateStr: string): Task[] {
  const all = tasksOnDate(tasks, dateStr)
  const timed = all.filter(isTimed)
  const companyUntimed = all.filter((t) => t.source === 'company' && !isTimed(t))
  const gcalBlocks = gcalTimedOnDate(gcalEvents, dateStr).map(gcalToTask)
  const busy = busyIntervals(gcalEvents, timed, dateStr)
  return [...timed, ...gcalBlocks, ...computeCompanySlots(companyUntimed, dateStr, busy)]
}

function DayColumn({
  date,
  tasks,
  gcalEvents,
  rowH,
  total
}: {
  date: Date
  tasks: Task[]
  gcalEvents: CalEvent[]
  rowH: number
  total: number
}): JSX.Element {
  const openTaskDraft = useUi((s) => s.openTaskDraft)
  const dateStr = toDateStr(date)
  const laid = layoutDay(dayBlocks(tasks, gcalEvents, dateStr))
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const startHour = useRef(DAY_START_HOUR)
  // selection stored as absolute hours (15-min snapped)
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null)
  const nf = isToday(date) ? nowFraction() : null

  const hourAt = (clientY: number): number => {
    const el = ref.current
    if (!el) return DAY_START_HOUR
    return hourFromColY(el.getBoundingClientRect(), clientY)
  }

  return (
    <div
      ref={ref}
      data-daycol={dateStr}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        dragging.current = true
        startHour.current = hourAt(e.clientY)
        setSel({ a: startHour.current, b: startHour.current })
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (dragging.current) setSel({ a: startHour.current, b: hourAt(e.clientY) })
      }}
      onPointerUp={() => {
        if (!dragging.current) return
        dragging.current = false
        if (sel) {
          const s = Math.min(sel.a, sel.b)
          let e = Math.max(sel.a, sel.b)
          if (e - s < TIME_SNAP) e = s + 1 // a plain click → default 1-hour task
          openTaskDraft({ date: dateStr, startBlock: s - DAY_START_HOUR, endBlock: e - DAY_START_HOUR })
        }
        setSel(null)
      }}
      className="relative min-w-0 cursor-crosshair border-r border-black/[0.06]"
      style={{ height: total }}
    >
      {Array.from({ length: DAY_BLOCK_COUNT }, (_, i) => (
        <div key={i} className="border-b border-black/[0.05]" style={{ height: rowH }} />
      ))}

      {sel && (
        <div
          className="pointer-events-none absolute inset-x-1 rounded-md border border-teal-400/60 bg-teal-300/25"
          style={{
            top: (Math.min(sel.a, sel.b) - DAY_START_HOUR) * rowH,
            height: Math.max(6, Math.abs(sel.b - sel.a) * rowH)
          }}
        />
      )}

      {laid.map(({ task, lane, cols }) => {
        const r = taskBlockRange(task)
        if (!r) return null
        const wPct = 100 / cols
        // keep only a tiny min so short blocks (e.g. a 15-min meeting) never spill past
        // their slot into the next event.
        const h = Math.max(11, r.height * total - 1)
        const style: React.CSSProperties = {
          top: r.top * total,
          height: h,
          left: `calc(${lane * wPct}% + 2px)`,
          width: `calc(${wPct}% - 4px)`
        }
        // Google Calendar meetings are read-only; everything else is drag-movable/resizable.
        if (task.kind === 'gcal') {
          return (
            <div key={task.id} className="pointer-events-auto absolute" style={style}>
              <EventItem task={task} variant="block" compact={h < 40} />
            </div>
          )
        }
        return (
          <TimedBlock key={task.id} task={task} style={style} compact={h < 40} fallbackDate={dateStr} rowH={rowH} />
        )
      })}

      {nf !== null && (
        <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: nf * total }}>
          <div className="relative">
            <div className="absolute -left-1 -top-[4px] h-2 w-2 rounded-full bg-rose-500" />
            <div className="h-[2px] w-full bg-rose-500" />
          </div>
        </div>
      )}
    </div>
  )
}

export default function WeekDayView({ tasks }: { tasks: Task[] }): JSX.Element {
  const { view, focusedDate, gcalEvents, rowH, setRowH } = useStore()
  const total = rowH * DAY_BLOCK_COUNT
  const days = view === 'day' ? [new Date(focusedDate)] : weekGrid(focusedDate)
  const cols = `${GUTTER}px repeat(${days.length}, minmax(0, 1fr))`

  // drag the time axis (hour gutter) up/down to zoom the calendar in/out (Google-Calendar style)
  const zoom = useRef<{ startY: number; startRowH: number } | null>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  // the rowH we're auto-fitting to; the paired [rowH] effect scrolls to 09:00 once rowH reaches it
  const fitTarget = useRef<number | null>(null)

  // Entering the week/day view (mount or day<->week switch): zoom so 09:00 -> end of day fills the
  // viewport and scroll so the day opens at 09:00 (earlier hours are above — scroll up to reach them).
  // Both the zoom and the scroll are applied in layout effects (before the browser paints), so there
  // is no 00:00->09:00 flash. We deliberately do NOT re-fit on window resize, so a manual hour-gutter
  // zoom (and the user's scroll position) survive resizes — the 09:00 default only re-applies on entry.
  useLayoutEffect(() => {
    const scroller = document.querySelector('[data-cal-scroll]') as HTMLElement | null
    if (!scroller) return
    const headerH = headerRef.current?.offsetHeight ?? 0
    const visibleHours = DAY_END_HOUR - DAY_DEFAULT_START_HOUR // 09:00 -> 24:00 = 15h
    const fit = clamp((scroller.clientHeight - headerH - 16) / visibleHours, MIN_ROW_H, MAX_ROW_H)
    if (Math.abs(rowH - fit) < 0.5) {
      // rows are already at the fitted height — scroll now (no re-render is coming)
      fitTarget.current = null
      scroller.scrollTop = (DAY_DEFAULT_START_HOUR - DAY_START_HOUR) * fit
    } else {
      // apply the zoom; the [rowH] effect scrolls once the taller rows commit (still pre-paint)
      fitTarget.current = fit
      setRowH(fit)
    }
  }, [view])

  // Runs after the auto-fit's rowH change commits (before paint) — scroll to 09:00 then disarm.
  // No-ops for a gutter-zoom rowH change (fitTarget is null unless an auto-fit just requested it).
  useLayoutEffect(() => {
    if (fitTarget.current === null || Math.abs(rowH - fitTarget.current) > 0.5) return
    fitTarget.current = null
    const scroller = document.querySelector('[data-cal-scroll]') as HTMLElement | null
    if (scroller) scroller.scrollTop = (DAY_DEFAULT_START_HOUR - DAY_START_HOUR) * rowH
  }, [rowH])

  return (
    <div className="rounded-xl border border-black/[0.06] bg-white/70">
      {/* header: dates + (rare) all-day tasks — pinned so the day/date stays visible when scrolled.
          The root must NOT be overflow-hidden or the sticky sticks to it (which never scrolls) instead
          of the CalendarTab scroll container; the body clips its own rounded bottom instead. */}
      <div
        ref={headerRef}
        className="sticky top-0 z-30 rounded-t-xl border-b border-black/[0.06] bg-white/95 backdrop-blur"
      >
        <div className="grid" style={{ gridTemplateColumns: cols }}>
          <div />
          {days.map((d, i) => {
            const ds = toDateStr(d)
            const allDay = tasksOnDate(tasks, ds).filter(
              (t) => t.source === 'personal' && !isTimed(t)
            )
            const gcalAllDay = gcalAllDayOnDate(gcalEvents, ds)
            return (
              <div key={i} className="min-w-0 border-l border-black/[0.06] px-1.5 py-2">
                <div className="text-center">
                  <div className="text-[11px] uppercase tracking-wide text-slate-400">
                    {view === 'day' ? MONTH_NAMES[d.getMonth()] : WEEKDAY_NAMES[(d.getDay() + 6) % 7]}
                  </div>
                  <div
                    className={`mx-auto mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-[17px] ${
                      isToday(d) ? 'bg-teal-500 font-semibold text-white' : 'text-slate-700'
                    }`}
                  >
                    {d.getDate()}
                  </div>
                </div>
                {(allDay.length > 0 || gcalAllDay.length > 0) && (
                  <div className="mt-1.5 space-y-1">
                    {gcalAllDay.map((e) => (
                      <div
                        key={e.id}
                        title={e.title}
                        className="truncate rounded-md px-2 py-1 text-[10.5px] font-medium text-white"
                        style={{ background: '#4b5563' }}
                      >
                        {e.title}
                      </div>
                    ))}
                    {allDay.map((t) => (
                      <EventItem key={t.id} task={t} variant="pill" />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* body: hour gutter + day columns (aligned via the same grid template) */}
      <div className="grid overflow-hidden rounded-b-xl" style={{ gridTemplateColumns: cols }}>
        <div
          className="cursor-ns-resize touch-none select-none"
          title="Drag up/down to zoom the time axis"
          onPointerDown={(e) => {
            if (e.button !== 0) return
            zoom.current = { startY: e.clientY, startRowH: rowH }
            ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            const z = zoom.current
            if (!z) return
            setRowH(clamp(z.startRowH + (e.clientY - z.startY) * 0.35, MIN_ROW_H, MAX_ROW_H))
          }}
          onPointerUp={() => {
            zoom.current = null
          }}
        >
          {Array.from({ length: DAY_BLOCK_COUNT }, (_, i) => (
            <div key={i} className="relative" style={{ height: rowH }}>
              <span className="absolute -top-[7px] right-2 text-[11px] font-medium text-slate-700">{hourLabel(i)}</span>
            </div>
          ))}
        </div>
        {days.map((d, i) => (
          <DayColumn key={i} date={d} tasks={tasks} gcalEvents={gcalEvents} rowH={rowH} total={total} />
        ))}
      </div>
    </div>
  )
}
