import { useMemo } from 'react'
import { useStore } from '../../store/useStore'
import { useUi } from '../../store/useUi'
import MonthView from './MonthView'
import WeekDayView from './WeekDayView'
import QuarterView from './QuarterView'
import YearView from './YearView'
import TaskPopup from './TaskPopup'
import UndatedPanel from './UndatedPanel'
import { MONTH_NAMES, dedupeCompanyVsGcal } from '../../lib/calendar'
import { toDateStr } from '@shared/date'

export default function CalendarTab(): JSX.Element {
  const { view, focusedDate, setFocusedDate, tasks, gcalEvents, filterSource } = useStore()
  const taskDraft = useUi((s) => s.taskDraft)
  const editTask = useUi((s) => s.editTask)

  const filtered = useMemo(() => {
    // only tasks assigned to Alex or Simplicity Group (personal tasks are always Alex's)
    const mine = tasks.filter((t) => t.mine ?? true)
    const base = filterSource === 'all' ? mine : mine.filter((t) => t.source === filterSource)
    return dedupeCompanyVsGcal(base, gcalEvents)
  }, [tasks, gcalEvents, filterSource])

  const d = new Date(focusedDate)
  const periodLabel = (() => {
    if (view === 'year') return `${d.getFullYear()}`
    if (view === 'quarter') return `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`
    if (view === 'week') return `${MONTH_NAMES[d.getMonth()]}`
    if (view === 'day') return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
    return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
  })()

  const nav = (dir: number): void => {
    const n = new Date(focusedDate)
    if (view === 'year') n.setFullYear(n.getFullYear() + dir)
    else if (view === 'quarter') n.setMonth(n.getMonth() + dir * 3)
    else if (view === 'week') n.setDate(n.getDate() + dir * 7)
    else if (view === 'day') n.setDate(n.getDate() + dir)
    else n.setMonth(n.getMonth() + dir)
    setFocusedDate(toDateStr(n))
  }

  return (
    <div className="flex h-full min-w-0">
      <UndatedPanel />

      <div className="flex h-full min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 px-5 py-3">
          <h1 className="text-[32px] font-medium">{periodLabel}</h1>
          <div className="ml-2 flex items-center gap-1">
            <button
              onClick={() => nav(-1)}
              className="h-8 w-8 rounded-lg border border-sg-line text-[18px] font-medium text-slate-700 hover:bg-slate-50 hover:text-sg-core"
            >
              ‹
            </button>
            <button
              onClick={() => setFocusedDate(toDateStr(new Date()))}
              className="rounded-lg border border-sg-line px-3 py-1.5 text-sm font-medium hover:border-teal-400/60"
            >
              Today
            </button>
            <button
              onClick={() => nav(1)}
              className="h-8 w-8 rounded-lg border border-sg-line text-[18px] font-medium text-slate-700 hover:bg-slate-50 hover:text-sg-core"
            >
              ›
            </button>
          </div>
        </div>

        <div data-cal-scroll className="min-h-0 min-w-0 flex-1 overflow-auto px-5 pb-5">
          {view === 'month' && <MonthView tasks={filtered} />}
          {(view === 'week' || view === 'day') && <WeekDayView tasks={filtered} />}
          {view === 'quarter' && <QuarterView tasks={filtered} />}
          {view === 'year' && <YearView tasks={filtered} />}
        </div>
      </div>

      {(taskDraft || editTask) && <TaskPopup />}
    </div>
  )
}
