import { useEffect, useState, type ReactNode } from 'react'
import Modal from '../ui/Modal'
import { useStore } from '../../store/useStore'
import { useUi } from '../../store/useUi'
import { SKILLS, FRAME_COSMETICS, type SkillId } from '@shared/constants'
import type { LedgerEntry, MissReason } from '@shared/types'

// A glossy Clash-of-Clans-style button (green by default, red for destructive/close).
function CocBtn({
  children,
  onClick,
  color = 'green'
}: {
  children: ReactNode
  onClick: () => void
  color?: 'green' | 'red'
}): JSX.Element {
  const p =
    color === 'red'
      ? { top: '#E0574A', bot: '#B02F22', border: '#7E2519', bevel: '#8E2A1D' }
      : { top: '#8FCB4B', bot: '#5EA023', border: '#3C7016', bevel: '#4A831B' }
  return (
    <button
      onClick={onClick}
      className="font-clash rounded-lg px-3.5 py-1.5 text-[13px] uppercase tracking-wide text-white transition-transform active:scale-95"
      style={{
        background: `linear-gradient(180deg, ${p.top}, ${p.bot})`,
        border: `1.5px solid ${p.border}`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.45), inset 0 -2px 0 ${p.bevel}, 0 2px 3px rgba(0,0,0,0.22)`,
        textShadow: '0 1.5px 0 rgba(0,0,0,0.3)'
      }}
    >
      {children}
    </button>
  )
}

// One row of the Options panel: brown label on the left, action button(s) on the right.
function OptRow({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2"
      style={{
        background: 'rgba(255,255,255,0.4)',
        border: '1px solid rgba(74,58,32,0.28)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)'
      }}
    >
      <span className="text-[15px] text-[#4A3A20]" style={{ textShadow: '0 1px 0 rgba(255,255,255,0.5)' }}>
        {label}
      </span>
      <div className="flex shrink-0 gap-2">{children}</div>
    </div>
  )
}

function SkillSelect({
  value,
  onChange,
  allowNone
}: {
  value: SkillId | null
  onChange: (v: SkillId | null) => void
  allowNone?: boolean
}): JSX.Element {
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange((e.target.value || null) as SkillId | null)}
      className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm"
    >
      {allowNone && <option value="">Any</option>}
      {SKILLS.map((s) => (
        <option key={s.id} value={s.id}>{s.label}</option>
      ))}
    </select>
  )
}

export default function ProfileModals(): JSX.Element {
  const { game, addTarget, deleteTarget, addReward, buyReward, deleteReward, buyFrame, equipFrame, setMonthlyTargets } = useStore()
  const { modal, setModal } = useUi()
  const close = (): void => setModal(null)
  const wallet = game?.wallet ?? 0

  // add shop item form
  const [shName, setShName] = useState('')
  const [shCost, setShCost] = useState(100)
  const [shImg, setShImg] = useState('')

  // add target form
  const [tSkill, setTSkill] = useState<SkillId | null>(SKILLS[0].id)
  const [tLevel, setTLevel] = useState(5)
  const [tName, setTName] = useState('')

  // add reward form
  const [rSkill, setRSkill] = useState<SkillId | null>(null)
  const [rLevel, setRLevel] = useState(5)
  const [rName, setRName] = useState('')
  const [rImg, setRImg] = useState('')

  // monthly quotas
  const [quotas, setQuotas] = useState<Record<string, number>>({})
  useEffect(() => {
    if (modal === 'monthly' && game) setQuotas({ ...game.monthlyTargets })
  }, [modal, game])

  // logs
  const [miss, setMiss] = useState<MissReason[]>([])
  const [ledger, setLedger] = useState<LedgerEntry[]>([])
  useEffect(() => {
    if (modal === 'missed') window.api.missReasons().then(setMiss)
    if (modal === 'ledger') window.api.ledger().then(setLedger)
  }, [modal])

  // settings
  const [musicFolder, setMusicFolder] = useState('')
  const [autostart, setAutostart] = useState(true)
  useEffect(() => {
    if (modal === 'settings')
      window.api.settings().then((s: any) => {
        setMusicFolder(s?.musicFolder ?? '')
        setAutostart(s?.autostart ?? true)
      })
  }, [modal])

  return (
    <>
      {/* Clash-of-Clans-styled Options panel: title bar + red X + rows of green buttons */}
      <Modal open={modal === 'options'} onClose={close} bare width={470}>
        <div
          className="font-clash overflow-hidden rounded-2xl"
          style={{ border: '3px solid #3A2C18', boxShadow: '0 24px 60px rgba(0,0,0,0.5)' }}
        >
          {/* title bar */}
          <div
            className="relative flex items-center justify-center px-5 py-3"
            style={{ background: 'linear-gradient(180deg, #6E5836, #4A3A20)', borderBottom: '2px solid #2C2110' }}
          >
            <span className="text-[22px] uppercase tracking-wide text-[#F6ECD0]" style={{ textShadow: '0 2px 2px rgba(0,0,0,0.45)' }}>
              Options
            </span>
            <button onClick={close} aria-label="Close" className="absolute right-3 top-1/2 -translate-y-1/2 active:scale-95">
              <span
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[15px] text-white"
                style={{
                  background: 'linear-gradient(180deg, #E0574A, #B02F22)',
                  border: '1.5px solid #7E2519',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.4), inset 0 -2px 0 #8E2A1D, 0 2px 3px rgba(0,0,0,0.3)',
                  textShadow: '0 1px 0 rgba(0,0,0,0.35)'
                }}
              >
                ✕
              </span>
            </button>
          </div>
          {/* body */}
          <div className="space-y-2.5 px-4 py-4" style={{ background: 'linear-gradient(180deg, #E7D8AE, #D6C089)' }}>
            <OptRow label="Targets">
              <CocBtn onClick={() => setModal('targets')}>View</CocBtn>
              <CocBtn onClick={() => setModal('addTarget')}>+ Add</CocBtn>
            </OptRow>
            <OptRow label="Rewards">
              <CocBtn onClick={() => setModal('rewards')}>View</CocBtn>
              <CocBtn onClick={() => setModal('addReward')}>+ Add</CocBtn>
            </OptRow>
            <OptRow label="Shop items">
              <CocBtn onClick={() => setModal('addShop')}>+ Add</CocBtn>
            </OptRow>
            <OptRow label="Monthly targets">
              <CocBtn onClick={() => setModal('monthly')}>Set</CocBtn>
            </OptRow>
            <OptRow label="Missed-task log">
              <CocBtn onClick={() => setModal('missed')}>View</CocBtn>
            </OptRow>
            <OptRow label="Points ledger">
              <CocBtn onClick={() => setModal('ledger')}>View</CocBtn>
            </OptRow>
            <OptRow label="Settings">
              <CocBtn onClick={() => setModal('settings')}>Open</CocBtn>
            </OptRow>
          </div>
        </div>
      </Modal>

      <Modal open={modal === 'addTarget'} onClose={close} title="Add target" width={420}>
        <div className="space-y-3">
          <SkillSelect value={tSkill} onChange={setTSkill} />
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[12px] text-sg-muted">Level</span>
              <input type="number" value={tLevel} onChange={(e) => setTLevel(Number(e.target.value))} className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] text-sg-muted">Name</span>
              <input value={tName} onChange={(e) => setTName(e.target.value)} placeholder="e.g. Edu" className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm" />
            </label>
          </div>
          <div className="flex justify-end">
            <button onClick={async () => { if (tSkill) { await addTarget(tSkill, tLevel, tName || 'Target'); setTName(''); close() } }} className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-white">Add</button>
          </div>
        </div>
      </Modal>

      <Modal open={modal === 'addReward'} onClose={close} title="Add reward" width={420}>
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[12px] text-sg-muted">Skill (optional)</span>
            <SkillSelect value={rSkill} onChange={setRSkill} allowNone />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[12px] text-sg-muted">Unlock level</span>
              <input type="number" value={rLevel} onChange={(e) => setRLevel(Number(e.target.value))} className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] text-sg-muted">Reward</span>
              <input value={rName} onChange={(e) => setRName(e.target.value)} placeholder="e.g. New watch" className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm" />
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-[12px] text-sg-muted">Image URL (optional)</span>
            <input value={rImg} onChange={(e) => setRImg(e.target.value)} placeholder="https://…" className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm" />
          </label>
          <div className="flex justify-end">
            <button onClick={async () => { await addReward(rSkill, rLevel, rName || 'Reward', rImg || null); setRName(''); setRImg(''); close() }} className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-white">Add</button>
          </div>
        </div>
      </Modal>

      <Modal open={modal === 'targets'} onClose={close} title="Targets" width={460}>
        <div className="space-y-2">
          {game?.targets.length ? game.targets.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-lg border border-sg-line px-3 py-2 text-sm">
              <span>{SKILLS.find((s) => s.id === t.skill)?.label} · Lvl {t.level} · <span className="font-medium">{t.name}</span>{t.achieved && ' ✓'}</span>
              <button onClick={() => deleteTarget(t.id)} className="text-[#C0563E] hover:underline">Delete</button>
            </div>
          )) : <p className="text-sm text-sg-muted">No targets yet. Use Options → Targets → + Add.</p>}
        </div>
      </Modal>

      <Modal open={modal === 'rewards'} onClose={close} title="Rewards" width={460}>
        <div className="space-y-2">
          {game?.rewards.length ? game.rewards.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-lg border border-sg-line px-3 py-2 text-sm">
              <span>{r.skill ? SKILLS.find((s) => s.id === r.skill)?.label : 'Any'} · Lvl {r.level} · <span className="font-medium">{r.name}</span>{r.claimed && ' 🎁'}</span>
              <button onClick={() => deleteReward(r.id)} className="text-[#C0563E] hover:underline">Delete</button>
            </div>
          )) : <p className="text-sm text-sg-muted">No rewards yet. Use Options → Rewards → + Add.</p>}
        </div>
      </Modal>

      <Modal open={modal === 'addShop'} onClose={close} title="Add shop item" width={420}>
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[12px] text-sg-muted">Item</span>
            <input value={shName} onChange={(e) => setShName(e.target.value)} placeholder="e.g. New watch" className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[12px] text-sg-muted">Cost (points)</span>
              <input type="number" value={shCost} onChange={(e) => setShCost(Number(e.target.value))} className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] text-sg-muted">Image URL (optional)</span>
              <input value={shImg} onChange={(e) => setShImg(e.target.value)} placeholder="https://…" className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm" />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              onClick={async () => {
                await addReward(null, 0, shName || 'Reward', shImg || null, Math.max(1, shCost))
                setShName('')
                setShImg('')
                setModal('shop')
              }}
              className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-white"
            >
              Add to shop
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={modal === 'shop'} onClose={close} title="Shop" width={640}>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[13px] text-sg-muted">Spend the points you earn from levelling up.</span>
          <span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-700">{wallet} pts</span>
        </div>
        {(() => {
          const items = (game?.rewards ?? []).filter((r) => (r.cost ?? 0) > 0)
          if (!items.length) {
            return <p className="text-sm text-sg-muted">No shop items yet. Use Options → Shop items → + Add.</p>
          }
          return (
            <div className="grid grid-cols-3 gap-3">
              {items.map((r) => {
                const owned = r.claimed
                const afford = wallet >= (r.cost ?? 0)
                return (
                  <div key={r.id} className="flex flex-col overflow-hidden rounded-xl border border-sg-line">
                    <div className="flex h-24 items-center justify-center bg-slate-50">
                      {r.imageUrl ? (
                        <img src={r.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-3xl">🎁</span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-2.5">
                      <div className="mb-2 flex-1 text-[13px] font-medium leading-tight">{r.name}</div>
                      {owned ? (
                        <span className="rounded-lg bg-slate-100 px-2 py-1.5 text-center text-[12px] font-medium text-slate-500">
                          ✓ Owned
                        </span>
                      ) : (
                        <button
                          disabled={!afford}
                          onClick={() => buyReward(r.id)}
                          className={`rounded-lg px-2 py-1.5 text-[12px] font-semibold text-white ${
                            afford ? 'bg-teal-500 hover:bg-teal-600' : 'cursor-not-allowed bg-slate-300'
                          }`}
                        >
                          {r.cost} pts
                        </button>
                      )}
                      <button
                        onClick={() => deleteReward(r.id)}
                        className="mt-1 text-[11px] text-slate-400 hover:text-[#C0563E]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })()}

        {/* Avatar frames */}
        <div className="mt-5 border-t border-black/5 pt-4">
          <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-400">Avatar frames</div>
          <div className="grid grid-cols-3 gap-3">
            {FRAME_COSMETICS.map((c) => {
              const owned = game?.cosmetics?.owned.includes(c.id)
              const equipped = game?.cosmetics?.equipped === c.id
              const afford = wallet >= c.cost
              return (
                <div key={c.id} className="flex flex-col items-center rounded-xl border border-sg-line p-2.5">
                  <div
                    className="mb-2 h-10 w-10 rounded-full"
                    style={{ background: `linear-gradient(135deg, ${c.light}, ${c.main}, ${c.dark})` }}
                  />
                  <div className="mb-2 text-[12px] font-medium">{c.name}</div>
                  {equipped ? (
                    <span className="w-full rounded-lg bg-teal-50 px-2 py-1 text-center text-[11px] font-semibold text-teal-600">
                      Equipped
                    </span>
                  ) : owned ? (
                    <button
                      onClick={() => equipFrame(c.id)}
                      className="w-full rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white"
                    >
                      Equip
                    </button>
                  ) : (
                    <button
                      disabled={!afford}
                      onClick={() => buyFrame(c.id)}
                      className={`w-full rounded-lg px-2 py-1 text-[11px] font-semibold text-white ${
                        afford ? 'bg-teal-500 hover:bg-teal-600' : 'cursor-not-allowed bg-slate-300'
                      }`}
                    >
                      {c.cost} pts
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          {game?.cosmetics?.equipped && (
            <button onClick={() => equipFrame(null)} className="mt-2 text-[11px] text-slate-400 hover:underline">
              Unequip (use level frame)
            </button>
          )}
        </div>
      </Modal>

      <Modal open={modal === 'monthly'} onClose={close} title="Monthly targets" width={440}>
        <div className="space-y-2">
          <p className="mb-2 text-[13px] text-sg-muted">Points of tasks to schedule each month, per skill.</p>
          {SKILLS.map((s) => (
            <div key={s.id} className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{s.label}</span>
              <input type="number" value={quotas[s.id] ?? 0} onChange={(e) => setQuotas({ ...quotas, [s.id]: Number(e.target.value) })} className="w-24 rounded-lg border border-sg-line px-2 py-1.5 text-sm" />
            </div>
          ))}
          <div className="flex justify-end pt-2">
            <button onClick={async () => { await setMonthlyTargets(quotas); close() }} className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-white">Save</button>
          </div>
        </div>
      </Modal>

      <Modal open={modal === 'missed'} onClose={close} title="Missed-task log" width={560}>
        <div className="space-y-2">
          {miss.length ? miss.map((m) => (
            <div key={m.id} className="rounded-lg border border-sg-line px-3 py-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">{m.taskTitle}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] ${m.outcome === 'waived' ? 'bg-sg-track text-sg-muted' : 'bg-[#C0563E]/12 text-[#C0563E]'}`}>{m.outcome}</span>
              </div>
              <div className="text-[12px] text-sg-muted">{m.date} · {m.category} · {m.reasonText}</div>
            </div>
          )) : <p className="text-sm text-sg-muted">No missed tasks logged.</p>}
        </div>
      </Modal>

      <Modal open={modal === 'ledger'} onClose={close} title="Points ledger" width={520}>
        <div className="space-y-1.5">
          {ledger.length ? ledger.slice(0, 200).map((e) => (
            <div key={e.id} className="flex items-center justify-between border-b border-sg-line/60 py-1.5 text-[13px]">
              <span className="text-sg-muted">{new Date(e.ts).toLocaleString()}</span>
              <span className="flex-1 px-3 truncate">{e.note}</span>
              <span className={`font-medium ${e.amount >= 0 ? 'text-sg-green' : 'text-[#C0563E]'}`}>{e.amount >= 0 ? '+' : ''}{e.amount}</span>
            </div>
          )) : <p className="text-sm text-sg-muted">No entries yet.</p>}
        </div>
      </Modal>

      <Modal open={modal === 'settings'} onClose={close} title="Settings" width={480}>
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[12px] text-sg-muted">Classical music folder</span>
            <input value={musicFolder} onChange={(e) => setMusicFolder(e.target.value)} placeholder="C:\\…\\music" className="w-full rounded-lg border border-sg-line px-2.5 py-2 text-sm" />
          </label>
          <p className="text-[12px] text-sg-muted">Drop .mp3 / .m4a / .flac files in this folder. A fresh track plays each day on app open.</p>
          <label className="flex items-center justify-between rounded-lg border border-sg-line px-3 py-2.5">
            <span className="text-sm">Open Life OS automatically at login</span>
            <input
              type="checkbox"
              checked={autostart}
              onChange={(e) => setAutostart(e.target.checked)}
              className="h-4 w-4 accent-teal-500"
            />
          </label>
          <p className="text-[11px] text-sg-muted">Applies to the installed app (not the dev build).</p>
          <div className="flex justify-end">
            <button
              onClick={async () => {
                await window.api.setMusicFolder(musicFolder)
                await window.api.setAutostart(autostart)
                close()
              }}
              className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-white"
            >
              Save
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
