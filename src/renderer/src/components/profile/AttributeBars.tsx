import { motion } from 'framer-motion'
import type { Skill } from '@shared/types'
import { SKILL_ABBR } from '@shared/constants'

// A dark tint of the category colour — used for the unfilled progress track (keeps the
// hue clearly visible but stays dark). factor 0.4 = 40% of the original brightness.
function superDark(hex: string, factor = 0.4): string {
  const h = hex.replace('#', '')
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const r = Math.round(parseInt(n.slice(0, 2), 16) * factor)
  const g = Math.round(parseInt(n.slice(2, 4), 16) * factor)
  const b = Math.round(parseInt(n.slice(4, 6), 16) * factor)
  return `rgb(${r}, ${g}, ${b})`
}

// Clash-Royale-style level bars: a colour-coded current-level square on the left, a
// thick animated progress bar (rounded rectangle) showing current/needed points in white
// in the middle, and the next-level number at the right end. Rows fill the box height.
export default function AttributeBars({ skills }: { skills: Skill[] }): JSX.Element {
  return (
    <div className="flex h-full min-h-[360px] flex-col justify-between gap-4">
      {skills.map((s) => {
        const pct = s.xpForNextLevel ? (s.xpIntoLevel / s.xpForNextLevel) * 100 : 0
        const width = `${Math.max(0, Math.min(100, pct))}%`
        return (
          <div key={s.id} className="flex flex-1 flex-col justify-center gap-1.5">
            <div className="font-clash text-[17px] text-slate-700">
              {s.label} <span className="text-[12px] text-slate-400">({SKILL_ABBR[s.id]})</span>
            </div>
            <div className="flex items-stretch gap-3">
              {/* current level — beveled square in the category colour */}
              <div
                className="flex w-16 shrink-0 items-center justify-center rounded-xl text-white"
                style={{
                  background: `linear-gradient(180deg, rgba(255,255,255,0.32), rgba(0,0,0,0.18)), ${s.color}`,
                  boxShadow:
                    'inset 0 1px 0 rgba(255,255,255,0.5), inset 0 -2px 4px rgba(0,0,0,0.22), 0 2px 3px rgba(0,0,0,0.18)'
                }}
              >
                <span className="text-[30px] font-bold leading-none" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.35)' }}>
                  {s.level}
                </span>
              </div>

              {/* thick progress track — inset, glossy fill (Clash-Royale style) */}
              <div
                className="relative min-h-[56px] flex-1 overflow-hidden rounded-xl"
                style={{
                  background: superDark(s.color),
                  boxShadow: 'inset 0 3px 6px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(255,255,255,0.05)'
                }}
              >
                <motion.div
                  className="h-full rounded-xl"
                  style={{
                    background: `linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.06) 45%, rgba(0,0,0,0.24) 100%), ${s.color}`,
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -3px 6px rgba(0,0,0,0.2)'
                  }}
                  initial={false}
                  animate={{ width }}
                  transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                />
                {/* current / needed points — centred, white */}
                <span
                  className="absolute inset-0 flex items-center justify-center text-[15px] font-bold text-white"
                  style={{ textShadow: '0 1px 3px rgba(0,0,0,0.6)' }}
                >
                  {s.xpIntoLevel}/{s.xpForNextLevel}
                </span>
                {/* next level number at the right end */}
                <span
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[14px] font-bold leading-none text-white"
                  style={{
                    background: 'linear-gradient(180deg, rgba(255,255,255,0.15), rgba(0,0,0,0.35)), #1e293b',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2), 0 1px 2px rgba(0,0,0,0.3)'
                  }}
                >
                  {s.level + 1}
                </span>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
