import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import confetti from 'canvas-confetti'
import { useStore } from '../../store/useStore'
import { QUOTES, SKILLS } from '@shared/constants'
import type { Reward } from '@shared/types'

function fireConfetti(): void {
  const colors = ['#14b8a6', '#d946ef', '#f59e0b', '#6366f1', '#f43f5e']
  confetti({ particleCount: 120, spread: 70, origin: { y: 0.6 }, colors })
  setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 55, origin: { x: 0 }, colors }), 200)
  setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 55, origin: { x: 1 }, colors }), 350)
}

function Balloons(): JSX.Element {
  const balloons = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => ({
        left: 8 + i * 11 + (i % 2 ? 3 : 0),
        color: SKILLS[i % SKILLS.length].color,
        delay: (i % 4) * 0.25,
        dur: 5 + (i % 3)
      })),
    []
  )
  return (
    <div className="pointer-events-none fixed inset-0 z-[55] overflow-hidden">
      {balloons.map((b, i) => (
        <div
          key={i}
          style={{
            left: `${b.left}%`,
            bottom: -80,
            animation: `float-up ${b.dur}s ease-in ${b.delay}s forwards`,
            position: 'absolute'
          }}
        >
          <svg width="44" height="60" viewBox="0 0 44 60">
            <ellipse cx="22" cy="24" rx="20" ry="24" fill={b.color} opacity="0.9" />
            <path d="M22 48 L18 58 L26 58 Z" fill={b.color} opacity="0.6" />
          </svg>
        </div>
      ))}
    </div>
  )
}

function RewardReveal({ reward, onDone }: { reward: Reward; onDone: () => void }): JSX.Element {
  const markRevealed = useStore((s) => s.markRewardRevealed)
  const CARD = 120
  const GAP = 10
  const STEP = CARD + GAP
  const TARGET = 32
  const CONTAINER = 760
  const finalX = -(TARGET * STEP) + (CONTAINER / 2 - CARD / 2)
  const [landed, setLanded] = useState(false)

  const strip = useMemo(() => {
    const arr: { color: string; isReward: boolean }[] = []
    for (let i = 0; i < 44; i++) {
      arr.push({ color: SKILLS[i % SKILLS.length].color, isReward: i === TARGET })
    }
    return arr
  }, [])

  useEffect(() => {
    if (landed) {
      markRevealed(reward.id)
      fireConfetti()
    }
  }, [landed])

  return (
    <motion.div
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/45 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="mb-4 text-[23px] font-medium text-white">Reward unlocked</div>
      <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-white/10" style={{ width: CONTAINER, height: 170 }}>
        <div className="absolute left-1/2 top-0 z-10 h-full w-[3px] -translate-x-1/2 bg-teal-500-light" />
        <motion.div
          className="flex h-full items-center gap-[10px] px-2"
          initial={{ x: 0 }}
          animate={{ x: finalX }}
          transition={{ duration: 4.6, ease: [0.12, 0.7, 0.1, 1] }}
          onAnimationComplete={() => setLanded(true)}
        >
          {strip.map((c, i) => (
            <div
              key={i}
              className="flex shrink-0 items-center justify-center rounded-xl"
              style={{ width: CARD, height: 130, background: c.isReward ? '#0f766e' : `${c.color}22`, border: c.isReward ? '2px solid #5eead4' : '1px solid rgba(255,255,255,0.15)' }}
            >
              {c.isReward ? (
                reward.imageUrl ? (
                  <img src={reward.imageUrl} alt={reward.name} className="max-h-[110px] max-w-[104px] rounded-md object-cover" />
                ) : (
                  <span className="px-1 text-center text-[13px] font-medium text-white">{reward.name}</span>
                )
              ) : (
                <span className="text-2xl opacity-40">🎁</span>
              )}
            </div>
          ))}
        </motion.div>
      </div>

      <AnimatePresence>
        {landed && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-5 text-center">
            <div className="text-[19px] font-medium text-white">{reward.name}</div>
            <button onClick={onDone} className="mt-3 rounded-lg bg-teal-500 px-5 py-2 text-sm font-medium text-white">
              Claim
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default function CelebrationLayer(): JSX.Element | null {
  const { celebrations, dequeueCelebration } = useStore()
  const current = celebrations[0]
  const [phase, setPhase] = useState<'congrats' | 'reward'>('congrats')
  const quote = useMemo(() => QUOTES[Math.floor(Math.random() * QUOTES.length)], [current?.id])

  useEffect(() => {
    if (current) {
      setPhase('congrats')
      fireConfetti()
    }
  }, [current?.id])

  if (!current) return null

  const walletGain = current.levelUps.reduce((a, l) => a + l.walletGain, 0)
  const topLevel = current.levelUps.length
    ? Math.max(...current.levelUps.map((l) => l.to))
    : null

  const finish = (): void => dequeueCelebration(current.id)
  const next = (): void => {
    if (current.rewards.length) setPhase('reward')
    else finish()
  }

  return (
    <>
      <Balloons />
      <AnimatePresence>
        {phase === 'congrats' && (
          <motion.div
            className="fixed inset-0 z-[58] flex items-center justify-center bg-black/30 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="w-[440px] rounded-2xl border border-sg-line bg-sg-clear p-7 text-center shadow-2xl"
              initial={{ scale: 0.9, y: 10 }}
              animate={{ scale: 1, y: 0 }}
            >
              <div className="text-[34px] font-medium text-teal-600">Congrats</div>
              {topLevel && (
                <div className="mt-1 text-[17px]">
                  You reached <span className="font-semibold">Level {topLevel}</span>
                </div>
              )}
              <p className="mx-auto mt-4 max-w-[340px] text-[15px] italic text-sg-core">“{quote.text}”</p>
              <p className="mt-1 text-[13px] text-sg-muted">— {quote.author}</p>
              {walletGain > 0 && (
                <div className="mt-5 inline-block rounded-full bg-sg-surface px-4 py-1.5 text-sm">
                  <span className="text-sg-muted">Wallet </span>
                  <span className="font-semibold text-teal-600">+{walletGain}</span>
                </div>
              )}
              <div>
                <button onClick={next} className="mt-6 rounded-lg bg-teal-500 px-6 py-2.5 text-sm font-medium text-white">
                  {current.rewards.length ? 'Open reward' : 'Continue'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {phase === 'reward' && current.rewards[0] && (
        <RewardReveal reward={current.rewards[0]} onDone={finish} />
      )}
    </>
  )
}
