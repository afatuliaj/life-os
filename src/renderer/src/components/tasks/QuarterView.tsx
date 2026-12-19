import type { Task } from '@shared/types'
import { useStore } from '../../store/useStore'
import { quarterDays, tasksOnDate, isToday, MONTH_NAMES } from '../../lib/calendar'
import { skillDef } from '@shared/constants'
import { toDateStr } from '@shared/date'

// Read-only overview: each day shows the date + one short coloured line per skill
// that had a COMPLETED personal task that day.
export default function QuarterView({ tasks }: { tasks: Task[] }): JSX.Element {
  const focusedDate = useStore((s) => s.focusedDate)
  const days = quarterDays(focusedDate)

  // group by month for readable columns
  const months: Record<number, Date[]> = {}
  for (const d of days) {
    const m = d.getMonth()
    ;(months[m] ??= []).push(d)
  }

  return (
    <div className="grid h-full grid-cols-3 gap-4">
      {Object.entries(months).map(([m, ds]) => (
        <div key={m} className="flex h-full flex-col rounded-xl border border-sg-line p-3">
          <div className="mb-2 shrink-0 text-[15px] font-medium">{MONTH_NAMES[Number(m)]}</div>
          <div className="grid flex-1 auto-rows-fr grid-cols-7 gap-1.5">
            {ds.map((d) => {
              const dateStr = toDateStr(d)
              const dayTasks = tasksOnDate(tasks, dateStr).filter(
                (t) => t.source === 'personal' && t.completion === 'Completed' && t.skill
              )
              const skills = Array.from(new Set(dayTasks.map((t) => t.skill!)))
              return (
                <div
                  key={dateStr}
                  className={`flex min-h-0 flex-col justify-between rounded-md border p-1 ${
                    isToday(d) ? 'border-teal-500' : 'border-sg-line'
                  }`}
                  title={`${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`}
                >
                  <div className="text-right text-[10px] text-sg-muted">{d.getDate()}</div>
                  <div className="flex flex-col gap-[2px]">
                    {skills.slice(0, 4).map((s) => (
                      <div
                        key={s}
                        className="h-[3px] w-full rounded-full"
                        style={{ background: skillDef(s).color }}
                      />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
