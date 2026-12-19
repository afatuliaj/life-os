import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../../store/useStore'
import { useUi } from '../../store/useUi'
import type { Task } from '@shared/types'
import { categoryDef, categoryFromTask, MISS_CATEGORIES, type MissCategory } from '@shared/constants'
import { isoToDateStr, toDateStr } from '@shared/date'
import { taskTimeLabel, isPastTask } from '../../lib/calendar'

interface Props {
  task: Task
  variant: 'pill' | 'block'
  compact?: boolean // short block — collapse to a single line
  // `managed` = a parent (TimedBlock) owns click/drag on the root; EventItem shouldn't
  // attach its own open-on-click or pointer-swallow (inner buttons still stop propagation).
  managed?: boolean
}

// Google Calendar meeting blocks: a dark grey for future, a lighter grey for past.
const GCAL_BG_FUTURE = '#4b5563' // slate-600
const GCAL_BG_PAST = '#94a3b8' // slate-400

export default function EventItem({ task, variant, compact = false, managed = false }: Props): JSX.Element {
  const { completeTask, notCompleted, waive } = useStore()
  const openEditTask = useUi((s) => s.openEditTask)
  const [reasonOpen, setReasonOpen] = useState(false)
  const [category, setCategory] = useState<MissCategory>('Other')
  const [reason, setReason] = useState('')

  const isGcal = task.kind === 'gcal'
  // Category colour: skills → their colour, personal-no-skill → Other (orange), company → Simplicity (slate).
  const color = categoryDef(categoryFromTask(task.source, task.skill)).color
  // Block background tint (hex alpha): blue/Physical ~15% (0x26), everything else ~20% (0x33).
  const fillHex = task.skill === 'physical' ? '26' : '33'
  const overdue = task.start ? isoToDateStr(task.start)! < toDateStr(new Date()) : false
  const past = isPastTask(task)
  const pending = task.completion === 'Pending'
  const done = task.completion === 'Completed'
  const missed = task.completion === 'Not completed'
  const waived = task.completion === 'Waived'

  const stop = (e: React.PointerEvent | React.MouseEvent): void => e.stopPropagation()

  // --- Google Calendar meeting: read-only grey block, laid out like a task (title at the
  // top, time underneath, same font sizes). past = lighter than future.
  // Double-click opens the meeting's video-call link (Meet/Zoom/Teams) in the default
  // browser; if the event has no link, nothing happens. ---
  if (isGcal) {
    const link = task.meetingLink ?? null
    return (
      <div className={`relative ${variant === 'block' ? 'h-full' : ''}`}>
        <div
          onPointerDown={stop}
          onDoubleClick={link ? () => window.api.openExternal(link) : undefined}
          title={link ? `${task.title}\nDouble-click to join the meeting` : task.title}
          className={`flex h-full flex-col overflow-hidden rounded-lg px-2 text-white ${
            compact ? 'py-0.5' : 'py-1.5'
          } ${link ? 'cursor-pointer' : ''}`}
          style={{ background: past ? GCAL_BG_PAST : GCAL_BG_FUTURE }}
        >
          <div className="min-w-0 flex-1">
            <div
              className={`truncate font-medium leading-tight ${
                variant === 'pill' || compact ? 'text-[12px]' : 'text-[13px]'
              }`}
            >
              {task.title}
            </div>
            {!compact && taskTimeLabel(task) && (
              <div className="truncate text-[11px] leading-tight text-white/65">{taskTimeLabel(task)}</div>
            )}
          </div>
        </div>
      </div>
    )
  }

  const subParts = [
    taskTimeLabel(task),
    task.points ? `${task.points}p` : '',
    task.recurrence !== 'None' ? '↻' : ''
  ].filter(Boolean)

  // Only completed / waived tasks fade. Anything still open — including overdue and
  // not-completed tasks in the past — stays fully opaque so it keeps demanding attention.
  const opacity = done || waived ? 0.5 : 1

  return (
    <div className={`relative ${variant === 'block' ? 'h-full' : ''}`}>
      <div
        onPointerDown={managed ? undefined : stop}
        onClick={managed ? undefined : () => openEditTask(task)}
        className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-lg px-2 ${
          compact ? 'py-0.5' : 'py-1.5'
        } ${variant === 'block' ? 'h-full justify-center' : ''}`}
        style={{
          opacity,
          // Completed/waived coloured tasks keep their category colour (just faded via `opacity`),
          // rather than turning grey — only a "not completed" miss switches to red.
          background: missed ? '#f43f5e14' : `${color}${fillHex}`,
          borderLeft: `3px solid ${missed ? '#f43f5e' : color}`
        }}
      >
        <div className="min-w-0 flex-1 pr-5">
          <div
            className={`truncate font-medium leading-tight ${
              variant === 'pill' || compact ? 'text-[12px]' : 'text-[13px]'
            } ${done || waived ? 'text-slate-400 line-through' : 'text-slate-800'}`}
          >
            {task.title}
          </div>
          {!compact && subParts.length > 0 && (
            <div className="truncate text-[11px] leading-tight text-slate-500">{subParts.join(' · ')}</div>
          )}
        </div>

        {/* "not completed" affordance — week/day (block) view only; a box with a faint red fill */}
        {pending && overdue && !compact && variant === 'block' && (
          <button
            onPointerDown={stop}
            onClick={(e) => {
              stop(e)
              notCompleted(task.id)
              setReasonOpen(true)
            }}
            className="absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-rose-500 transition-colors hover:bg-rose-500/15"
            style={{ background: 'rgba(244,63,94,0.08)' }}
          >
            Not completed
          </button>
        )}
        {missed && !compact && variant === 'block' && (
          <button
            onPointerDown={stop}
            onClick={(e) => {
              stop(e)
              setReasonOpen(true)
            }}
            className="absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-rose-500 transition-colors hover:bg-rose-500/15"
            style={{ background: 'rgba(244,63,94,0.08)' }}
          >
            ✕ reason
          </button>
        )}

        {/* completion checkbox — small square, bottom-right */}
        {(pending || done) && (
          <button
            onPointerDown={stop}
            onClick={(e) => {
              stop(e)
              if (pending) completeTask(task.id)
            }}
            title={done ? 'Completed' : 'Mark completed'}
            className="absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-[4px] border transition-colors"
            style={{ borderColor: color, background: done ? color : 'transparent' }}
          >
            {done && <span className="text-[10px] font-bold leading-none text-white">✓</span>}
          </button>
        )}
      </div>

      <AnimatePresence>
        {reasonOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onPointerDown={stop}
            className="absolute left-0 top-full z-30 mt-1 w-56 space-y-1.5 rounded-xl border border-black/10 bg-white p-2 shadow-xl"
          >
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MissCategory)}
              className="w-full rounded-md border border-black/10 px-2 py-1 text-[12px]"
            >
              {MISS_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (waives the -5)"
              className="w-full rounded-md border border-black/10 px-2 py-1 text-[12px]"
            />
            <div className="flex justify-end gap-1.5">
              <button onClick={() => setReasonOpen(false)} className="rounded-md px-2 py-1 text-[12px] text-slate-500">
                Keep -5
              </button>
              <button
                onClick={() => { waive(task.id, category, reason); setReasonOpen(false) }}
                className="rounded-md bg-teal-500 px-2.5 py-1 text-[12px] font-medium text-white"
              >
                Waive
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
