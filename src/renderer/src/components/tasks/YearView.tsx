import type { Task } from '@shared/types'
import { useStore } from '../../store/useStore'
import { monthsOfYear, tasksInMonth, MONTH_NAMES } from '../../lib/calendar'
import { SKILLS } from '@shared/constants'

// Read-only annual scoreboard: 12 months, each with points-per-skill earned
// (completed personal tasks) that month, in a compact small-font table.
export default function YearView({ tasks }: { tasks: Task[] }): JSX.Element {
  const focusedDate = useStore((s) => s.focusedDate)
  const months = monthsOfYear(focusedDate)

  return (
    <div className="grid h-full auto-rows-fr grid-cols-4 gap-4">
      {months.map((mDate) => {
        const monthTasks = tasksInMonth(tasks, mDate.getFullYear(), mDate.getMonth()).filter(
          (t) => t.source === 'personal' && t.completion === 'Completed'
        )
        const perSkill: Record<string, number> = {}
        for (const t of monthTasks) {
          if (t.skill) perSkill[t.skill] = (perSkill[t.skill] ?? 0) + t.points
        }
        const rows = SKILLS.filter((s) => perSkill[s.id])
        const total = Object.values(perSkill).reduce((a, b) => a + b, 0)

        return (
          <div key={mDate.getMonth()} className="flex flex-col rounded-xl border border-sg-line p-4">
            <div className="mb-3 flex items-baseline justify-between">
              <span className="text-[12px] text-sg-muted">{total} pts</span>
              <span className="text-[17px] font-medium">{MONTH_NAMES[mDate.getMonth()]}</span>
            </div>
            {rows.length === 0 ? (
              <div className="text-[12px] text-sg-muted">No activity</div>
            ) : (
              <div className="space-y-1">
                {rows.map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-1.5 text-sg-muted">
                      <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
                      {s.label}
                    </span>
                    <span className="font-medium">{perSkill[s.id]}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
