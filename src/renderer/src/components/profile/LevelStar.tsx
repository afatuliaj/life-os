// Clash-Royale-style experience-level badge: a gold starburst with the number in the middle.
// Used for the total level (sum of skill levels) on the profile picture.

function burst(points: number, outer: number, inner: number): string {
  const cx = 50
  const cy = 50
  const pts: string[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (Math.PI / points) * i - Math.PI / 2
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`)
  }
  return pts.join(' ')
}

export default function LevelStar({
  level,
  size = 56
}: {
  level: number
  size?: number
}): JSX.Element {
  const digits = String(level).length
  const fontSize = digits >= 3 ? 30 : digits === 2 ? 38 : 44

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label={`Level ${level}`}>
      <defs>
        <radialGradient id="ls-gold" cx="50%" cy="38%" r="65%">
          <stop offset="0%" stopColor="#FFE9A8" />
          <stop offset="45%" stopColor="#F7C33F" />
          <stop offset="100%" stopColor="#E28C0A" />
        </radialGradient>
      </defs>
      {/* darker rim */}
      <polygon points={burst(12, 49, 33)} fill="#A85E06" />
      {/* gold face */}
      <polygon points={burst(12, 44, 29)} fill="url(#ls-gold)" stroke="#C77A08" strokeWidth="1" />
      {/* number */}
      <text
        x="50"
        y="50"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="Neue Haas Display, sans-serif"
        fontWeight="700"
        fontSize={fontSize}
        fill="#ffffff"
        stroke="#9A5400"
        strokeWidth="1.4"
        paintOrder="stroke"
      >
        {level}
      </text>
    </svg>
  )
}
