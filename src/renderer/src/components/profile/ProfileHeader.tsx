import { useStore } from '../../store/useStore'
import { frameCosmetic } from '@shared/constants'
import ProfileFrame from './ProfileFrame'
import headshot from '../../assets/avatar-placeholder.svg'

// Centre identity panel: a large framed avatar, then the level + name big side by side
// with the streak small next to them.
export default function ProfileHeader(): JSX.Element {
  const game = useStore((s) => s.game)
  const skills = game?.skills ?? []
  const streak = game?.streak?.current ?? 0
  const cos = frameCosmetic(game?.cosmetics?.equipped)

  // Displayed level = sum of the four skill levels − 3, so an all-level-1 profile reads as 1.
  const totalLevel = Math.max(1, skills.reduce((a, s) => a + s.level, 0) - 3)

  return (
    <div className="flex h-full flex-col items-center justify-center gap-5">
      <div
        title={`Total level ${totalLevel}`}
        style={{ filter: 'drop-shadow(0 10px 20px rgba(0,0,0,0.22))' }}
      >
        <ProfileFrame
          level={totalLevel}
          imgSrc={headshot}
          width={400}
          theme={cos ? { main: cos.main, dark: cos.dark, light: cos.light } : null}
        />
      </div>

      <div className="flex items-center justify-center gap-4">
        <span className="font-clash text-[52px] leading-none text-slate-800">Alex</span>
        <span className="self-center whitespace-nowrap text-[34px] font-semibold leading-none text-orange-500">
          🔥{streak}
        </span>
      </div>
    </div>
  )
}
