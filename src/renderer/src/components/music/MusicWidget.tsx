import { useEffect, useRef, useState } from 'react'

interface Song {
  name: string
  url: string
}

function pretty(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
}

export default function MusicWidget(): JSX.Element {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [list, setList] = useState<Song[]>([])
  const [idx, setIdx] = useState(0)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    ;(async () => {
      const [today, all] = await Promise.all([window.api.musicToday(), window.api.musicList()])
      setList(all)
      if (today && all.length) {
        const start = all.findIndex((s: Song) => s.name === today.name)
        setIdx(start >= 0 ? start : 0)
      }
    })()
  }, [])

  // Autoplay the day's track on open (Electron allows gesture-free autoplay).
  useEffect(() => {
    const a = audioRef.current
    if (!a || !list.length) return
    a.src = list[idx].url
    a.volume = 0.5
    a.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
  }, [list, idx])

  const toggle = (): void => {
    const a = audioRef.current
    if (!a) return
    if (a.paused) {
      a.play().then(() => setPlaying(true)).catch(() => {})
    } else {
      a.pause()
      setPlaying(false)
    }
  }
  const next = (): void => {
    if (list.length) setIdx((i) => (i + 1) % list.length)
  }

  return (
    <footer className="flex items-center gap-3 border-t border-black/5 bg-white/50 px-5 py-2 backdrop-blur">
      <audio ref={audioRef} onEnded={next} />
      <span className="text-[13px] text-sg-muted">♪</span>
      {list.length === 0 ? (
        <span className="text-[12px] text-sg-muted">
          Add classical .mp3 files to your music folder (Options → Settings) for a daily track.
        </span>
      ) : (
        <>
          <button
            onClick={toggle}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-500 text-white"
          >
            {playing ? '❚❚' : '▶'}
          </button>
          <button onClick={next} className="text-[13px] text-sg-muted hover:text-sg-core" title="Next">
            ⏭
          </button>
          <span className="truncate text-[13px]">{pretty(list[idx]?.name ?? '')}</span>
          <span className="ml-auto text-[11px] text-sg-muted">Classical · daily pick</span>
        </>
      )}
    </footer>
  )
}
