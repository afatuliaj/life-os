import { useMemo } from 'react'
import { useStore } from '../../store/useStore'
import { useUi } from '../../store/useUi'
import { SKILLS } from '@shared/constants'
import { toMonthStr } from '@shared/date'

export default function MonthlyTargetWindow(): JSX.Element {
  const { tasks, game } = useStore()
  const setModal = useUi((s) => s.setModal)
  const month = toMonthStr(new Date())

  const scheduled = useMemo(() => {
    const acc: Record<string, number> = {}
    for (const t of tasks) {
      if (t.source !== 'personal' || !t.skill || !t.start) continue
      if (toMonthStr(new Date(t.start)) !== month) continue
      acc[t.skill] = (acc[t.skill] ?? 0) + t.points
    }
    return acc
  }, [tasks, month])

  const quotas = game?.monthlyTargets ?? {}
  const active = SKILLS.filter((s) => (quotas[s.id] ?? 0) > 0)

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[15px] font-medium">This month to schedule</span>
        <button
          onClick={() => setModal('monthly')}
          className="text-[12px] text-teal-600 hover:underline"
        >
          Edit
        </button>
      </div>

      {active.length === 0 ? (
        <p className="text-[13px] text-sg-muted">
          No monthly targets set. Use Options → Monthly targets.
        </p>
      ) : (
        <div className="flex items-end justify-around gap-3" style={{ height: 150 }}>
          {active.map((s) => {
            const quota = quotas[s.id]
            const remaining = Math.max(0, quota - (scheduled[s.id] ?? 0))
            const frac = quota ? remaining / quota : 0
            const done = remaining === 0
            return (
              <div key={s.id} className="flex h-full flex-col items-center justify-end gap-1">
                <span className="text-[12px] font-semibold">{done ? '✓' : remaining}</span>
                <div className="relative flex w-6 flex-1 items-end overflow-hidden rounded bg-sg-track">
                  <div
                    className="w-full rounded transition-all"
                    style={{
                      height: `${done ? 100 : frac * 100}%`,
                      background: done ? '#14b8a6' : s.color
                    }}
                  />
                </div>
                <span className="max-w-12 truncate text-[11px] text-sg-muted" title={s.label}>
                  {s.label}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
