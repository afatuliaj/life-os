import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer
} from 'recharts'
import type { Skill } from '@shared/types'

// Each axis, both OUTSIDE the grid: the level number just beyond the outer ring, the
// skill name further out still.
function AxisTick(props: any): JSX.Element {
  const { x, y, cx, cy, textAnchor, payload } = props
  const [label, lvl] = String(payload.value).split('|')
  const dx = cx - x
  const dy = cy - y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  // both away from the centre (outside): number nearer the ring, name furthest out
  const nx = x - ux * 8
  const ny = y - uy * 8
  const lx = x - ux * 30
  const ly = y - uy * 30
  return (
    <g fontFamily="'Supercell Magic', 'Neue Haas Display'">
      <text x={nx} y={ny} textAnchor="middle" dominantBaseline="central" fontSize={18} fill="#0f172a">
        {lvl}
      </text>
      <text x={lx} y={ly} textAnchor={textAnchor} dominantBaseline="central" fontSize={13} fill="#475569">
        {label}
      </text>
    </g>
  )
}

export default function SkillRadar({ skills }: { skills: Skill[] }): JSX.Element {
  const data = skills.map((s) => ({ skill: `${s.label}|${s.level}`, level: s.level }))
  const maxLevel = Math.max(5, ...skills.map((s) => s.level))

  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart data={data} outerRadius="63%" margin={{ top: 44, right: 76, bottom: 44, left: 76 }}>
        <PolarGrid stroke="#e2e8f0" gridType="polygon" />
        <PolarAngleAxis dataKey="skill" tick={<AxisTick />} />
        <PolarRadiusAxis domain={[0, maxLevel]} tick={false} axisLine={false} allowDecimals={false} tickCount={maxLevel + 1} />
        <Radar
          dataKey="level"
          stroke="#d946ef"
          strokeWidth={2.5}
          fill="#d946ef"
          fillOpacity={0.18}
          isAnimationActive={false}
        />
      </RadarChart>
    </ResponsiveContainer>
  )
}
