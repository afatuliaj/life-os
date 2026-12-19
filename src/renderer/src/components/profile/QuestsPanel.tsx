import { useStore } from '../../store/useStore'

export default function QuestsPanel(): JSX.Element {
  const quests = useStore((s) => s.game?.quests ?? [])
  const onClaim = useStore((s) => s.claimQuest)
  const items = quests.filter((q) => q.period === 'weekly')
  return (
    <div>
      <div className="space-y-2.5">
        {items.length === 0 && <p className="text-[12px] text-slate-400">No quests.</p>}
        {items.map((q) => {
          const pct = q.target ? (q.progress / q.target) * 100 : 0
          return (
            <div key={q.id} className="rounded-xl border border-black/[0.06] bg-slate-50 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-normal leading-tight text-slate-700">{q.desc}</span>
                <span className="shrink-0 text-[17px] font-bold text-amber-500">+{q.reward}</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${q.complete ? 'bg-amber-400' : 'bg-teal-500'}`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
                {q.claimed ? (
                  <span className="shrink-0 text-[11px] font-medium text-slate-400">✓ Claimed</span>
                ) : q.complete ? (
                  <button
                    onClick={() => onClaim(q.id)}
                    className="shrink-0 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-amber-500"
                  >
                    Claim
                  </button>
                ) : (
                  <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
                    {q.progress}/{q.target}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
