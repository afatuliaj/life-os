import { create } from 'zustand'
import type { Task } from '@shared/types'

export type ModalKind =
  | null
  | 'options'
  | 'targets'
  | 'rewards'
  | 'monthly'
  | 'missed'
  | 'addTarget'
  | 'addReward'
  | 'settings'
  | 'ledger'
  | 'shop'
  | 'addShop'

export interface TaskDraft {
  date: string
  startBlock: number
  endBlock: number
}

interface UiState {
  modal: ModalKind
  setModal: (m: ModalKind) => void

  taskDraft: TaskDraft | null
  openTaskDraft: (d: TaskDraft) => void
  closeTaskDraft: () => void

  editTask: Task | null
  openEditTask: (t: Task) => void
  closeEditTask: () => void

  // true while a calendar task is being dragged (so the "No date" inbox can show a drop hint)
  draggingTask: boolean
  setDraggingTask: (v: boolean) => void
}

export const useUi = create<UiState>((set) => ({
  modal: null,
  setModal: (m) => set({ modal: m }),

  taskDraft: null,
  openTaskDraft: (d) => set({ taskDraft: d }),
  closeTaskDraft: () => set({ taskDraft: null }),

  editTask: null,
  openEditTask: (t) => set({ editTask: t }),
  closeEditTask: () => set({ editTask: null }),

  draggingTask: false,
  setDraggingTask: (v) => set({ draggingTask: v })
}))
