import { useMemo, useState } from 'react'
import Modal from '../ui/Modal'
import { useStore } from '../../store/useStore'
import { useUi } from '../../store/useUi'
import {
  CATEGORIES,
  categoryDef,
  categoryFromTask,
  matchKeyword,
  suggestedPoints,
  DAY_START_HOUR,
  DAY_END_HOUR,
  type TaskCategory
} from '@shared/constants'
import type { RecurrenceFreq } from '@shared/types'
import { toDateStr } from '@shared/date'
import { hourMinLabel, snapHour } from '../../lib/calendar'

function isoFrom(dateStr: string, hour: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (hour >= 24) return new Date(y, m - 1, d, 23, 59, 0, 0).toISOString()
  const clamped = Math.max(0, hour)
  const h = Math.floor(clamped)
  const min = Math.round((clamped - h) * 60)
  return new Date(y, m - 1, d, h, min, 0, 0).toISOString()
}

const RECUR: { v: RecurrenceFreq; label: string }[] = [
  { v: 'None', label: 'Does not repeat' },
  { v: 'Daily', label: 'Daily' },
  { v: 'Weekly', label: 'Weekly' },
  { v: 'Weekday', label: 'Every weekday' },
  { v: 'Monthly', label: 'Monthly' }
]

function Row({ icon, children }: { icon: string; children: React.ReactNode }): JSX.Element {
  return (
    <div className="flex items-center gap-3">
      <span className="w-5 text-center text-[15px] text-slate-400">{icon}</span>
      <div className="flex-1">{children}</div>
    </div>
  )
}

export default function TaskPopup(): JSX.Element {
  const { createTask, updateTask, changeSource, deleteTask, completeTask, notCompleted } = useStore()
  const { taskDraft, editTask, closeTaskDraft, closeEditTask } = useUi()

  const initial = useMemo(() => {
    if (editTask) {
      const s = editTask.start ? new Date(editTask.start) : new Date()
      const e = editTask.end ? new Date(editTask.end) : new Date(s.getTime() + 3600000)
      const sh = snapHour(s.getHours() + s.getMinutes() / 60)
      const eh = snapHour(e.getHours() + e.getMinutes() / 60)
      return {
        title: editTask.title,
        category: categoryFromTask(editTask.source, editTask.skill),
        points: editTask.points,
        date: toDateStr(s),
        startHour: sh,
        endHour: eh > sh ? eh : sh + 1,
        recurrence: editTask.recurrence
      }
    }
    const d = taskDraft!
    const startHour = snapHour(DAY_START_HOUR + d.startBlock)
    const endHour = Math.min(DAY_END_HOUR, snapHour(DAY_START_HOUR + d.endBlock))
    return {
      title: '',
      // New tasks default to Simplicity (company) with the game controls locked.
      category: 'simplicity' as TaskCategory,
      points: suggestedPoints(Math.max(1, endHour - startHour)),
      date: d.date,
      startHour,
      endHour,
      recurrence: 'None' as RecurrenceFreq
    }
  }, [editTask, taskDraft])

  const [title, setTitle] = useState(initial.title)
  const [category, setCategory] = useState<TaskCategory>(initial.category)
  const [points, setPoints] = useState<number>(initial.points)
  const [date, setDate] = useState(initial.date)
  const [startHour, setStartHour] = useState(initial.startHour)
  const [endHour, setEndHour] = useState(initial.endHour)
  const [recurrence, setRecurrence] = useState<RecurrenceFreq>(initial.recurrence)
  const [busy, setBusy] = useState(false)

  const cat = categoryDef(category)
  const gamified = cat.gamified

  const close = (): void => {
    closeTaskDraft()
    closeEditTask()
  }

  // Typing a keyword (gym/padel/walk/read) auto-selects its category + points — only for NEW tasks,
  // never while editing (a title tweak must not silently re-tag/move an existing task or reset points).
  const onTitleChange = (value: string): void => {
    setTitle(value)
    if (editTask) return
    const m = matchKeyword(value)
    if (m) {
      setCategory(m.category)
      setPoints(m.points)
    }
  }

  const save = async (): Promise<void> => {
    setBusy(true)
    const start = isoFrom(date, startHour)
    const end = isoFrom(date, Math.max(startHour + 0.25, endHour))
    const pts = gamified ? points : 0
    try {
      if (editTask) {
        if (cat.source !== editTask.source) {
          // switched to a category in the other Notion DB (e.g. Simplicity -> Other): move the task
          await changeSource(editTask.id, {
            source: cat.source,
            title: title || '(untitled)',
            skill: cat.skill,
            points: pts,
            start,
            end,
            recurrence
          })
        } else {
          await updateTask(editTask.id, { title, skill: cat.skill, points: pts, start, end, recurrence })
        }
      } else {
        await createTask({
          source: cat.source,
          title: title || '(untitled)',
          skill: cat.skill,
          points: pts,
          start,
          end,
          recurrence
        })
      }
      close()
    } catch (err) {
      // eslint-disable-next-line no-alert
      alert(`Could not save to Notion: ${(err as Error)?.message ?? err}`)
    } finally {
      setBusy(false)
    }
  }

  // 15-minute steps across the day window
  const hours = Array.from(
    { length: (DAY_END_HOUR - DAY_START_HOUR) * 4 + 1 },
    (_, i) => DAY_START_HOUR + i * 0.25
  )
  const hhmm = (h: number): string => hourMinLabel(h)

  return (
    <Modal open onClose={close} width={560}>
      <input
        autoFocus
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        placeholder="Add title"
        className="mb-5 w-full border-b-2 border-slate-200 pb-2 text-[24px] font-light outline-none placeholder:text-slate-300 focus:border-teal-500"
      />

      {/* Category selector — 6 chips. Simplicity → company DB, all else → personal. */}
      <div className="mb-5 flex flex-wrap gap-2">
        {CATEGORIES.map((c) => {
          const on = category === c.id
          return (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className="rounded-full px-3 py-1 text-[13px] font-medium transition-colors"
              style={
                on
                  ? { background: c.color, color: '#fff' }
                  : { background: `${c.color}1a`, color: c.color }
              }
            >
              {c.label}
            </button>
          )
        })}
      </div>

      <div className="space-y-3.5">
        <Row icon="🕐">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-black/10 px-2 py-1.5"
            />
            <select value={startHour} onChange={(e) => setStartHour(Number(e.target.value))} className="rounded-lg border border-black/10 px-2 py-1.5">
              {hours.slice(0, -1).map((h) => (
                <option key={h} value={h}>{hhmm(h)}</option>
              ))}
            </select>
            <span className="text-slate-400">–</span>
            <select value={endHour} onChange={(e) => setEndHour(Number(e.target.value))} className="rounded-lg border border-black/10 px-2 py-1.5">
              {hours.filter((h) => h > startHour).map((h) => (
                <option key={h} value={h}>{hhmm(h)}</option>
              ))}
            </select>
          </div>
        </Row>

        <Row icon="↻">
          <select value={recurrence} onChange={(e) => setRecurrence(e.target.value as RecurrenceFreq)} className="rounded-lg border border-black/10 px-2 py-1.5 text-sm">
            {RECUR.map((r) => (
              <option key={r.v} value={r.v}>{r.label}</option>
            ))}
          </select>
        </Row>

        <Row icon="★">
          <div className="flex items-center gap-2 text-sm">
            <input
              type="number"
              value={gamified ? points : 0}
              disabled={!gamified}
              onChange={(e) => setPoints(Number(e.target.value))}
              className="w-24 rounded-lg border border-black/10 px-2 py-1.5 disabled:bg-slate-100 disabled:text-slate-400"
            />
            <span className="text-slate-400">
              points{!gamified ? ` · no points for ${cat.label}` : ''}
            </span>
          </div>
        </Row>
      </div>

      {editTask && (
        <div className="mt-5 flex items-center gap-2 border-t border-black/5 pt-4">
          <button
            onClick={() => { completeTask(editTask.id); close() }}
            className="rounded-full bg-teal-500 px-4 py-1.5 text-[13px] font-medium text-white hover:bg-teal-600"
          >
            Mark completed
          </button>
          <button
            onClick={() => { notCompleted(editTask.id); close() }}
            className="rounded-full border border-rose-200 px-4 py-1.5 text-[13px] font-medium text-rose-500 hover:bg-rose-50"
          >
            Not completed
          </button>
        </div>
      )}

      <div className="mt-6 flex items-center justify-between">
        {editTask ? (
          <button
            onClick={() => { deleteTask(editTask.id, editTask.recurrenceGroup ? 'all' : 'this'); close() }}
            className="text-sm text-rose-500 hover:underline"
          >
            Delete{editTask.recurrenceGroup ? ' all' : ''}
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button onClick={close} className="rounded-full px-4 py-2 text-sm text-slate-500 hover:text-slate-800">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={busy}
            className="rounded-full bg-slate-800 px-6 py-2 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
