import { useStore } from '../../store/useStore'
import { SKILLS } from '@shared/constants'
import MonthlyTargetWindow from './MonthlyTargetWindow'

function Stat({ label, value }: { label: string; value: string | number }): JSX.Element {
  return (
    <div className="rounded-xl bg-slate-50 p-3 text-center">
      <div className="text-[24px] font-normal leading-none text-slate-800">{value}</div>
      <div className="mt-1 text-[11px] text-slate-400">{label}</div>
    </div>
  )
}

export default function StatsPanel(): JSX.Element {
  const game = useStore((s) => s.game)
  const stats = game?.stats
  const streak = game?.streak
  if (!stats) return <div />
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Tasks done" value={stats.totalCompleted} />
        <Stat label="This month" value={stats.completedThisMonth} />
        <Stat label="Completion" value={`${Math.round(stats.completionRate * 100)}%`} />
        <Stat label="Best streak" value={streak?.best ?? 0} />
      </div>
      <div>
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">By category</div>
        <div className="space-y-1.5">
          {SKILLS.map((s) => (
            <div key={s.id} className="flex items-center gap-2 text-[12px]">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="flex-1 text-slate-600">{s.label}</span>
              <span className="font-normal tabular-nums text-slate-700">{stats.perSkill[s.id] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-black/5 pt-3">
        <MonthlyTargetWindow />
      </div>
    </div>
  )
}
