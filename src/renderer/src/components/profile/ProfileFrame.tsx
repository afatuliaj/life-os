// A Clash-Royale-style hexagonal avatar frame that upgrades with your total level.
// The metal tier steps up (stone → bronze → silver → gold) every few levels, adding a
// crest gem + tier stars. The level number sits in a gold star at the bottom.

interface Metal {
  main: string
  dark: string
  light: string
}
const METAL: Metal[] = [
  { main: '#AEB4BD', dark: '#767C86', light: '#E7EAEE' }, // stone
  { main: '#C77B3E', dark: '#87491F', light: '#EBA96A' }, // bronze
  { main: '#C3CAD6', dark: '#868FA1', light: '#F1F4FA' }, // silver
  { main: '#F2C14E', dark: '#B27C13', light: '#FBE58F' } // gold
]

const TIER_STEP = 4 // metal tier steps every N levels

function tierFor(level: number): number {
  return Math.min(METAL.length - 1, Math.floor((Math.max(1, level) - 1) / TIER_STEP))
}

const cx = 120
const cy = 110
const R = 90
// SVG viewBox height. Cropped just below the frame + level badge so there is no dead
// space under the avatar (the level star now sits ON the avatar, not below it).
const VBH = 216

function hexPoints(radius: number): string {
  return [0, 60, 120, 180, 240, 300]
    .map((d) => {
      const a = (d * Math.PI) / 180
      return `${(cx + radius * Math.cos(a)).toFixed(1)},${(cy + radius * Math.sin(a)).toFixed(1)}`
    })
    .join(' ')
}

function starPath(scx: number, scy: number, points: number, outer: number, inner: number): string {
  const pts: string[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (Math.PI / points) * i - Math.PI / 2
    pts.push(`${(scx + r * Math.cos(a)).toFixed(1)},${(scy + r * Math.sin(a)).toFixed(1)}`)
  }
  return pts.join(' ')
}

export default function ProfileFrame({
  level,
  imgSrc,
  width = 216,
  theme
}: {
  level: number
  imgSrc: string
  width?: number
  theme?: { main: string; dark: string; light: string } | null
}): JSX.Element {
  const L = Math.max(1, level)
  const tier = tierFor(L)
  // An equipped cosmetic overrides the level metal; gems/stars still grow with level.
  const m = theme ?? METAL[tier]

  const hexClip = 'polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)'
  const numStr = String(L)
  const numFont = numStr.length >= 3 ? 20 : numStr.length === 2 ? 25 : 29

  return (
    <div className="relative shrink-0" style={{ width, height: (width * VBH) / 240 }}>
      {/* avatar clipped into the hexagon */}
      <div
        className="absolute overflow-hidden"
        style={{
          left: '12.5%',
          top: `${((cy - R * Math.sin(Math.PI / 3)) / VBH) * 100}%`,
          width: '75%',
          height: `${((2 * R * Math.sin(Math.PI / 3)) / VBH) * 100}%`,
          clipPath: hexClip,
          background: 'linear-gradient(160deg, #eef2f7, #d3dce8)'
        }}
      >
        <img src={imgSrc} alt="Alex" className="h-full w-full object-cover object-top" />
      </div>

      {/* frame decorations */}
      <svg viewBox={`0 0 240 ${VBH}`} className="pointer-events-none absolute inset-0 h-full w-full">
        <defs>
          <radialGradient id="pf-xpstar" cx="50%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#CDEDFC" />
            <stop offset="42%" stopColor="#57B0EC" />
            <stop offset="100%" stopColor="#1C74BE" />
          </radialGradient>
        </defs>

        {/* hexagon ring (metal, bevelled) */}
        <polygon points={hexPoints(R)} fill="none" stroke={m.dark} strokeWidth={12} strokeLinejoin="round" />
        <polygon points={hexPoints(R)} fill="none" stroke={m.main} strokeWidth={8} strokeLinejoin="round" />
        <polygon points={hexPoints(R - 4)} fill="none" stroke={m.light} strokeWidth={2} strokeLinejoin="round" opacity={0.85} />

        {/* top crest gem — appears from bronze up */}
        {tier >= 1 && (
          <>
            <circle cx={cx} cy={cy - R - 2} r={8} fill={m.dark} />
            <circle cx={cx} cy={cy - R - 2} r={5.5} fill={m.light} />
            <circle cx={cx - 1.5} cy={cy - R - 4} r={1.6} fill="#fff" opacity={0.9} />
          </>
        )}
        {tier >= 2 && (
          <>
            <circle cx={cx - 20} cy={cy - R + 4} r={4.5} fill={m.main} stroke={m.dark} strokeWidth={0.8} />
            <circle cx={cx + 20} cy={cy - R + 4} r={4.5} fill={m.main} stroke={m.dark} strokeWidth={0.8} />
          </>
        )}

        {/* tier stars just under the frame */}
        {Array.from({ length: tier }).map((_, i) => {
          const total = tier
          const spacing = 20
          const sx = cx + (i - (total - 1) / 2) * spacing
          const sy = cy + R * Math.sin(Math.PI / 3) + 14
          return (
            <polygon
              key={`ts${i}`}
              points={starPath(sx, sy, 5, 6.5, 2.8)}
              fill={m.main}
              stroke={m.dark}
              strokeWidth={0.8}
            />
          )
        })}

        {/* level number in a Clash-of-Clans blue star, overlapping the avatar bottom-right */}
        <g style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))' }}>
          {/* navy base / border */}
          <polygon points={starPath(178, 182, 8, 35, 23)} fill="#0B3E70" />
          {/* main faceted blue star */}
          <polygon
            points={starPath(178, 182, 8, 33, 21)}
            fill="url(#pf-xpstar)"
            stroke="#0B4C86"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          {/* inset light bevel */}
          <polygon
            points={starPath(178, 182, 8, 29, 18)}
            fill="none"
            stroke="#CDEDFC"
            strokeWidth={1.3}
            strokeLinejoin="round"
            opacity={0.6}
          />
          <text
            x={178}
            y={183}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="'Supercell Magic', 'Neue Haas Display', sans-serif"
            fontSize={numFont}
            fill="#ffffff"
            stroke="#0B3E70"
            strokeWidth={2}
            paintOrder="stroke"
          >
            {numStr}
          </text>
        </g>
      </svg>
    </div>
  )
}
