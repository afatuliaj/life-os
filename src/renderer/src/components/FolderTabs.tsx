import { useStore } from '../store/useStore'
import mark from '../assets/sg-mark.png'

const TABS: { id: 'tasks' | 'profile'; label: string; accent: string }[] = [
  { id: 'tasks', label: 'Tasks', accent: '#14b8a6' },
  { id: 'profile', label: 'Profile', accent: '#d946ef' }
]

export default function FolderTabs(): JSX.Element {
  const { activeTab, setTab } = useStore()

  return (
    <div className="flex items-end gap-1 px-3 pt-2.5">
      <div className="mb-1.5 mr-2 flex items-center gap-2 pl-1">
        <img src={mark} alt="" className="h-6 w-6 rounded" />
        <span className="text-[15px] font-medium tracking-tight text-sg-core/80">Life OS</span>
      </div>
      {TABS.map((t, i) => {
        const active = activeTab === t.id
        // Folder-tab shape: outer corner angled, inner edge straight.
        const clip =
          i === 0
            ? 'polygon(0 100%, 20px 0, 100% 0, 100% 100%)'
            : 'polygon(0 0, calc(100% - 20px) 0, 100% 100%, 0 100%)'
        return (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{ clipPath: clip }}
            className={`relative flex-1 pb-2.5 pt-3 text-center text-[17px] transition-colors ${
              active
                ? 'bg-white font-medium text-sg-core shadow-[0_-2px_10px_rgba(0,0,0,0.05)]'
                : 'bg-white/35 font-normal text-sg-muted hover:bg-white/55'
            }`}
          >
            {active && (
              <span
                className="absolute inset-x-0 top-0 mx-auto h-[3px] w-[64px] rounded-full"
                style={{ background: t.accent }}
              />
            )}
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
