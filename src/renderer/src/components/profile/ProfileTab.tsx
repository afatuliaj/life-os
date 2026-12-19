import { useStore } from '../../store/useStore'
import ProfileHeader from './ProfileHeader'
import AttributeBars from './AttributeBars'
import SkillRadar from './SkillRadar'
import QuestsPanel from './QuestsPanel'
import StatsPanel from './StatsPanel'
import ProfileModals from './ProfileModals'

// A white, slightly-inset ("depressed") card; the grey page shows through the gaps.
function Section({
  title,
  children,
  className
}: {
  title?: string
  children: React.ReactNode
  className?: string
}): JSX.Element {
  return (
    <div
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.06] ${className ?? ''}`}
      style={{ boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)' }}
    >
      {title && (
        /* Clash-of-Clans style parchment plaque title bar across the top of the card */
        <div
          className="px-5 py-2.5 text-center"
          style={{
            background: 'linear-gradient(180deg, #EBDCB2, #D8C489)',
            borderBottom: '2px solid #B89F6C',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)'
          }}
        >
          <h3
            className="font-clash text-[19px] uppercase tracking-wide text-[#4A3A20]"
            style={{ textShadow: '0 1px 0 rgba(255,255,255,0.5)' }}
          >
            {title}
          </h3>
        </div>
      )}
      <div className="min-h-0 flex-1 p-5">{children}</div>
    </div>
  )
}

export default function ProfileTab(): JSX.Element {
  const game = useStore((s) => s.game)
  if (!game) return <div className="p-8 text-slate-500">Loading…</div>

  return (
    <div className="h-full overflow-auto bg-black/95 p-5 font-clash">
      {/* one grid so the Stats column lines up under the Quests column; fills the width */}
      <div className="grid gap-5" style={{ gridTemplateColumns: '1fr 1.05fr 1fr' }}>
        <Section>
          <ProfileHeader />
        </Section>
        <Section title="Skills">
          <div className="flex h-full items-center justify-center">
            <div className="h-full min-h-[440px] w-full">
              <SkillRadar skills={game.skills} />
            </div>
          </div>
        </Section>
        <Section title="Quests">
          <QuestsPanel />
        </Section>

        {/* second row: attributes span the first two columns, stats under quests */}
        <Section title="Attributes" className="col-span-2">
          <AttributeBars skills={game.skills} />
        </Section>
        <Section title="Stats">
          <StatsPanel />
        </Section>
      </div>

      <ProfileModals />
    </div>
  )
}
