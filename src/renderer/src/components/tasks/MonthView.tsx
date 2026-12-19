import { useEffect, useRef, useState } from 'react'
import type { Task } from '@shared/types'
import { useStore } from '../../store/useStore'
import { useUi } from '../../store/useUi'
import EventItem from './EventItem'
import {
  monthGrid,
  tasksOnDate,
  isToday,
  sameMonth,
  WEEKDAY_NAMES,
  DAY_BLOCK_COUNT,
  dropDateAt,
  shiftTaskToDate,
  isUndatedDrop
} from '../../lib/calendar'
import { toDateStr, isoToDateStr } from '@shared/date'

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n))
}

// A task pill you can drag from one day cell to another (keeps the time; changes only the date).
// A plain click opens the editor.
function MonthTaskPill({ task }: { task: Task }): JSX.Element {
  const openEditTask = useUi((s) => s.openEditTask)
  const setDraggingTask = useUi((s) => s.setDraggingTask)
  const updateTask = useStore((s) => s.updateTask)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!ghost) return
    const move = (e: PointerEvent): void => {
      const d = drag.current
      if (!d) return
      if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) {
        d.moved = true
        setDraggingTask(true)
      }
      setGhost({ x: e.clientX, y: e.clientY })
    }
    const up = (e: PointerEvent): void => {
      const d = drag.current
      drag.current = null
      setGhost(null)
      setDraggingTask(false)
      if (!d) return
      if (!d.moved) {
        openEditTask(task)
        return
      }
      // dropped on the "No date" inbox → un-schedule the task
      if (isUndatedDrop(e.clientX, e.clientY)) {
        updateTask(task.id, { start: null, end: null })
        return
      }
      const target = dropDateAt(e.clientX, e.clientY)
      if (target && target !== isoToDateStr(task.start)) {
        const shifted = shiftTaskToDate(task, target)
        if (shifted) updateTask(task.id, shifted)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [ghost !== null])

  return (
    <div
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.stopPropagation()
        drag.current = { x: e.clientX, y: e.clientY, moved: false }
        setGhost({ x: e.clientX, y: e.clientY })
      }}
      className="cursor-grab touch-none active:cursor-grabbing"
    >
      <EventItem task={task} variant="pill" managed />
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

function DayCell({ date, tasks }: { date: Date; tasks: Task[] }): JSX.Element {
  const focusedDate = useStore((s) => s.focusedDate)
  const openTaskDraft = useUi((s) => s.openTaskDraft)
  const dateStr = toDateStr(date)
  const dayTasks = tasksOnDate(tasks, dateStr)
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const startBlock = useRef(0)
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null)

  const inMonth = sameMonth(date, focusedDate)
  const today = isToday(date)

  const blockAt = (clientY: number): number => {
    const el = ref.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    return clamp(Math.floor(((clientY - rect.top) / rect.height) * DAY_BLOCK_COUNT), 0, DAY_BLOCK_COUNT - 1)
  }

  return (
    <div
      ref={ref}
      data-daycell={dateStr}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        dragging.current = true
        startBlock.current = blockAt(e.clientY)
        setSel({ a: startBlock.current, b: startBlock.current })
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (dragging.current) setSel({ a: startBlock.current, b: blockAt(e.clientY) })
      }}
      onPointerUp={() => {
        if (!dragging.current) return
        dragging.current = false
        if (sel) {
          openTaskDraft({
            date: dateStr,
            startBlock: Math.min(sel.a, sel.b),
            endBlock: Math.max(sel.a, sel.b) + 1
          })
        }
        setSel(null)
      }}
      className={`relative flex min-h-0 cursor-crosshair flex-col border-b border-r border-black/[0.06] p-1.5 ${
        inMonth ? '' : 'bg-black/[0.02]'
      }`}
    >
      <div className="mb-1 flex justify-end">
        <span
          className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12px] ${
            today
              ? 'bg-teal-500 font-semibold text-white'
              : inMonth
                ? 'text-slate-700'
                : 'text-slate-400'
          }`}
        >
          {date.getDate()}
        </span>
      </div>

      {sel && (
        <div
          className="pointer-events-none absolute inset-x-1.5 rounded-md border border-teal-400/60 bg-teal-300/25"
          style={{
            top: `${(Math.min(sel.a, sel.b) / DAY_BLOCK_COUNT) * 100}%`,
            height: `${((Math.abs(sel.b - sel.a) + 1) / DAY_BLOCK_COUNT) * 100}%`
          }}
        />
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {dayTasks.map((t) => (
          <MonthTaskPill key={t.id} task={t} />
        ))}
      </div>
    </div>
  )
}

export default function MonthView({ tasks }: { tasks: Task[] }): JSX.Element {
  const focusedDate = useStore((s) => s.focusedDate)
  const days = monthGrid(focusedDate)
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border-l border-t border-black/[0.06] bg-white/70">
      <div className="grid shrink-0 grid-cols-7">
        {WEEKDAY_NAMES.map((w) => (
          <div key={w} className="border-b border-r border-black/[0.06] px-2 py-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">
            {w}
          </div>
        ))}
      </div>
      <div className="grid flex-1 grid-cols-7" style={{ gridTemplateRows: 'repeat(6, minmax(0, 1fr))' }}>
        {days.map((d) => (
          <DayCell key={toDateStr(d)} date={d} tasks={tasks} />
        ))}
      </div>
    </div>
  )
}
