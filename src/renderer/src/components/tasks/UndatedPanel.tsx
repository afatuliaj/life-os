import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../store/useStore'
import { useUi } from '../../store/useUi'
import { categoryDef, categoryFromTask } from '@shared/constants'
import type { Task } from '@shared/types'
import { dropTargetAt, hourToIso } from '../../lib/calendar'

// Right-hand inbox of Notion tasks that have no date, plus a quick-add.
// Quick-add follows the app-wide default (Simplicity / company, no points).
export default function UndatedPanel(): JSX.Element {
  const tasks = useStore((s) => s.tasks)
  const createTask = useStore((s) => s.createTask)
  const updateTask = useStore((s) => s.updateTask)
  const openEditTask = useUi((s) => s.openEditTask)
  const draggingTask = useUi((s) => s.draggingTask)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)

  // pointer-drag state: drop an undated task onto a calendar day/time to schedule it
  const drag = useRef<{ task: Task; x: number; y: number; moved: boolean } | null>(null)
  const [ghost, setGhost] = useState<{ title: string; x: number; y: number } | null>(null)

  useEffect(() => {
    if (!ghost) return
    const move = (e: PointerEvent): void => {
      const d = drag.current
      if (!d) return
      if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true
      setGhost({ title: d.task.title, x: e.clientX, y: e.clientY })
    }
    const up = (e: PointerEvent): void => {
      const d = drag.current
      drag.current = null
      setGhost(null)
      if (!d) return
      if (!d.moved) {
        openEditTask(d.task)
        return
      }
      const target = dropTargetAt(e.clientX, e.clientY)
      if (target) {
        updateTask(d.task.id, {
          start: hourToIso(target.dateStr, target.hour),
          end: hourToIso(target.dateStr, target.hour + 1)
        })
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [ghost !== null])

  // undated tasks assigned to Alex or Simplicity Group and not marked done in Notion
  const undated = useMemo(
    () =>
      tasks
        .filter((t) => !t.start && !t.notionDone && (t.mine ?? true))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [tasks]
  )

  const add = async (): Promise<void> => {
    const t = title.trim()
    if (!t || busy) return
    setBusy(true)
    try {
      const cat = categoryDef('simplicity')
      await createTask({
        source: cat.source,
        title: t,
        skill: cat.skill,
        points: 0,
        start: null,
        end: null,
        recurrence: 'None'
      })
      setTitle('')
    } catch (err) {
      // eslint-disable-next-line no-alert
      alert(`Could not add to Notion: ${(err as Error)?.message ?? err}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      data-undated-drop
      className={`flex w-64 shrink-0 flex-col border-r border-black/[0.06] bg-white/50 transition-colors ${
        draggingTask ? 'bg-teal-50/80 ring-2 ring-inset ring-teal-400/70' : ''
      }`}
    >
      <div className="border-b border-black/[0.06] px-4 py-3">
        <div className="text-[15px] font-medium text-slate-700">No date</div>
        <div className={`text-[11px] ${draggingTask ? 'font-medium text-teal-600' : 'text-slate-400'}`}>
          {draggingTask
            ? '⤵ Drop here to unschedule'
            : `${undated.length} task${undated.length === 1 ? '' : 's'} to schedule · drag on/off the calendar`}
        </div>
      </div>

      <div className="border-b border-black/[0.06] p-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add()
          }}
          placeholder="+ Add a task…"
          className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-[13px] outline-none placeholder:text-slate-400 focus:border-teal-500"
        />
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {undated.length === 0 ? (
          <p className="px-1 py-2 text-[12px] text-slate-400">
            Nothing here. Undated Notion tasks show up in this list.
          </p>
        ) : (
          undated.map((t) => {
            const cat = categoryDef(categoryFromTask(t.source, t.skill))
            return (
              <div
                key={t.id}
                onPointerDown={(e) => {
                  if (e.button !== 0) return
                  drag.current = { task: t, x: e.clientX, y: e.clientY, moved: false }
                  setGhost({ title: t.title, x: e.clientX, y: e.clientY })
                }}
                className="flex w-full cursor-grab touch-none select-none items-center gap-2 rounded-lg border border-black/[0.06] bg-white px-2.5 py-2 text-left transition-colors hover:border-teal-400/60 active:cursor-grabbing"
                title="Drag onto the calendar to schedule · click to open"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: cat.color }} />
                <span className="min-w-0 flex-1 truncate text-[13px] text-slate-700">{t.title}</span>
              </div>
            )
          })
        )}
      </div>

      {ghost && (
        <div
          className="pointer-events-none fixed z-50 max-w-[220px] truncate rounded-lg border border-teal-400/60 bg-white px-2.5 py-1.5 text-[12px] font-medium text-slate-700 shadow-xl"
          style={{ left: ghost.x + 12, top: ghost.y + 12 }}
        >
          {ghost.title}
        </div>
      )}
    </div>
  )
}
