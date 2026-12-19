import { useEffect, useState } from 'react'
import { useStore } from './store/useStore'
import FolderTabs from './components/FolderTabs'
import TopBar from './components/TopBar'
import CalendarTab from './components/tasks/CalendarTab'
import ProfileTab from './components/profile/ProfileTab'
import CelebrationLayer from './components/celebrate/CelebrationLayer'
import MusicWidget from './components/music/MusicWidget'
import bg from './assets/bg.avif'

export default function App(): JSX.Element {
  const activeTab = useStore((s) => s.activeTab)
  const loadAll = useStore((s) => s.loadAll)
  const reloadTasks = useStore((s) => s.reloadTasks)
  const reloadGame = useStore((s) => s.reloadGame)
  const reloadGcal = useStore((s) => s.reloadGcal)
  const undo = useStore((s) => s.undo)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    loadAll()
    const offSync = window.api.onSyncUpdated(() => reloadTasks())
    const offGame = window.api.onGameUpdated(() => {
      reloadTasks()
      reloadGame()
    })
    const offGcal = window.api.onGcalUpdated(() => reloadGcal())
    return () => {
      offSync()
      offGame()
      offGcal()
    }
  }, [loadAll, reloadTasks, reloadGame, reloadGcal])

  // Ctrl/Cmd+Z anywhere (except while typing in a field) undoes the last action.
  useEffect(() => {
    const onKey = async (e: KeyboardEvent): Promise<void> => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
      if (e.key !== 'z' && e.key !== 'Z') return
      const el = document.activeElement as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return
      e.preventDefault()
      const res = await undo()
      setToast(res?.ok ? `Undid: ${res.label ?? 'last action'}` : 'Nothing to undo')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2200)
    return () => clearTimeout(t)
  }, [toast])

  return (
    <div className="relative flex h-full w-full items-stretch justify-center overflow-hidden">
      {/* photo background */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${bg})` }}
      />
      {/* centred app card (no backdrop-filter to avoid containing-block quirks) */}
      <div className="relative z-10 m-3 flex h-auto w-full min-w-0 max-w-[1840px] flex-col overflow-hidden rounded-[20px] bg-white/[0.94] shadow-[0_20px_60px_rgba(0,0,0,0.28)] ring-1 ring-black/5 md:m-5">
        <FolderTabs />
        <TopBar />
        <main className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          {activeTab === 'tasks' ? <CalendarTab /> : <ProfileTab />}
        </main>
        <MusicWidget />
      </div>
      <CelebrationLayer />

      {toast && (
        <div className="pointer-events-none fixed bottom-6 left-1/2 z-[60] -translate-x-1/2">
          <div className="rounded-full bg-slate-900/90 px-4 py-2 text-[13px] font-medium text-white shadow-xl ring-1 ring-white/10">
            {toast}
          </div>
        </div>
      )}
    </div>
  )
}
