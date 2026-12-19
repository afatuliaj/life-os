// Session-scoped undo stack. Each user action snapshots the whole local store BEFORE it
// runs, then registers a "Notion inverse" (unarchive / archive / restore-props) to run on
// undo. On undo we run the Notion inverse and restore the local snapshot — that single
// restore reverts every derived effect (XP, wallet, level, ledger, history, task cache).
import { getDb, setDb, type DbShape } from '../db/store'

export interface UndoEntry {
  label: string
  db: DbShape
  notionUndo: () => Promise<void>
}

const stack: UndoEntry[] = []
const MAX = 40

// Snapshot the store now (pre-action). Returns commit(notionUndo) — call it AFTER the
// action succeeds so a failed action leaves no undo entry.
export function beginUndo(label: string): (notionUndo: () => Promise<void>) => void {
  const snapshot = JSON.parse(JSON.stringify(getDb())) as DbShape
  let committed = false
  return (notionUndo: () => Promise<void>) => {
    if (committed) return
    committed = true
    stack.push({ label, db: snapshot, notionUndo })
    if (stack.length > MAX) stack.shift()
  }
}

export function canUndo(): boolean {
  return stack.length > 0
}

export async function performUndo(): Promise<{ ok: boolean; label?: string }> {
  const entry = stack.pop()
  if (!entry) return { ok: false }
  try {
    await entry.notionUndo()
  } catch (err) {
    console.error('[undo] Notion revert failed:', err)
  }
  setDb(entry.db) // restore local store — reverts every derived game/task effect at once
  return { ok: true, label: entry.label }
}

export function clearUndo(): void {
  stack.length = 0
}
