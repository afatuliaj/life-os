import { useStore, type CalView } from '../store/useStore'
import { useUi, type ModalKind } from '../store/useUi'
import Segmented from './ui/Segmented'

export default function TopBar(): JSX.Element {
  const { activeTab, view, setView, refresh, game } = useStore()
  const setModal = useUi((s) => s.setModal)

  const viewOpts: { value: CalView; label: string }[] = [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
    { value: 'quarter', label: 'Quarter' },
    { value: 'year', label: 'Year' }
  ]

  const open = (m: ModalKind) => () => setModal(m)

  return (
    <div className="flex items-center gap-3 border-b border-black/5 px-5 py-2.5">
      {activeTab === 'tasks' ? (
        <>
          <div className="ml-auto flex items-center gap-3">
            <Segmented options={viewOpts} value={view} onChange={setView} size="sm" />
            <button
              onClick={() => refresh()}
              className="rounded-full border border-black/8 bg-white/70 px-3.5 py-1.5 text-sm font-medium transition-colors hover:bg-white"
              title="Refresh from Notion"
            >
              Refresh
            </button>
          </div>
        </>
      ) : (
        <div className="ml-auto flex items-center gap-3 font-clash">
          <div className="rounded-full bg-white/70 px-4 py-1.5 text-sm">
            <span className="text-sg-muted">Total points </span>
            <span className="font-semibold text-teal-600">{game?.wallet ?? 0}</span>
          </div>
          <button
            onClick={open('shop')}
            className="rounded-full border border-black/8 bg-white/70 px-4 py-1.5 text-sm text-sg-core transition-colors hover:bg-white"
          >
            🛒 Shop
          </button>
          <button
            onClick={open('options')}
            className="rounded-full border border-black/8 bg-white/70 px-4 py-1.5 text-sm text-sg-core transition-colors hover:bg-white"
          >
            Options
          </button>
        </div>
      )}
    </div>
  )
}
