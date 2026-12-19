import { contextBridge, ipcRenderer } from 'electron'

function subscribe(channel: string, cb: (payload: any) => void): () => void {
  const listener = (_e: unknown, payload: any): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api = {
  // config
  sources: () => ipcRenderer.invoke('config:sources'),

  // tasks
  listTasks: () => ipcRenderer.invoke('tasks:list'),
  createTask: (input: unknown) => ipcRenderer.invoke('tasks:create', input),
  updateTask: (pageId: string, fields: unknown) =>
    ipcRenderer.invoke('tasks:update', { pageId, fields }),
  reschedule: (pageId: string, start: string, end: string) =>
    ipcRenderer.invoke('tasks:reschedule', { pageId, start, end }),
  changeSource: (pageId: string, input: unknown) =>
    ipcRenderer.invoke('tasks:changeSource', { pageId, input }),
  completeTask: (pageId: string) => ipcRenderer.invoke('tasks:complete', { pageId }),
  notCompleted: (pageId: string) => ipcRenderer.invoke('tasks:notCompleted', { pageId }),
  waive: (pageId: string, category: string, reasonText: string) =>
    ipcRenderer.invoke('tasks:waive', { pageId, category, reasonText }),
  deleteTask: (pageId: string, scope?: 'this' | 'all') =>
    ipcRenderer.invoke('tasks:delete', { pageId, scope }),
  undo: () => ipcRenderer.invoke('tasks:undo'),
  refresh: () => ipcRenderer.invoke('sync:refresh'),

  // game
  gameState: () => ipcRenderer.invoke('game:state'),
  ledger: () => ipcRenderer.invoke('game:ledger'),
  missReasons: () => ipcRenderer.invoke('game:missReasons'),
  history: () => ipcRenderer.invoke('game:history'),
  addTarget: (skill: string, level: number, name: string) =>
    ipcRenderer.invoke('game:addTarget', { skill, level, name }),
  deleteTarget: (id: string) => ipcRenderer.invoke('game:deleteTarget', { id }),
  addReward: (skill: string | null, level: number, name: string, imageUrl: string | null, cost?: number) =>
    ipcRenderer.invoke('game:addReward', { skill, level, name, imageUrl, cost }),
  buyReward: (id: string) => ipcRenderer.invoke('game:buyReward', { id }),
  deleteReward: (id: string) => ipcRenderer.invoke('game:deleteReward', { id }),
  markRewardRevealed: (id: string) => ipcRenderer.invoke('game:markRewardRevealed', { id }),
  claimQuest: (id: string) => ipcRenderer.invoke('game:claimQuest', { id }),
  buyFrame: (id: string) => ipcRenderer.invoke('game:buyFrame', { id }),
  equipFrame: (id: string | null) => ipcRenderer.invoke('game:equipFrame', { id }),
  setMonthlyTargets: (targets: Record<string, number>) =>
    ipcRenderer.invoke('game:setMonthlyTargets', { targets }),

  // shell
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', { url }),

  // settings + music
  settings: () => ipcRenderer.invoke('settings:get'),
  setMusicFolder: (folder: string) => ipcRenderer.invoke('settings:setMusicFolder', { folder }),
  setAutostart: (enabled: boolean) => ipcRenderer.invoke('settings:setAutostart', { enabled }),
  musicList: () => ipcRenderer.invoke('music:list'),
  musicToday: () => ipcRenderer.invoke('music:today'),

  // google calendar (read-only)
  gcalEvents: () => ipcRenderer.invoke('gcal:list'),
  gcalStatus: () => ipcRenderer.invoke('gcal:status'),
  gcalRefresh: () => ipcRenderer.invoke('gcal:refresh'),

  // events
  onSyncUpdated: (cb: (p: any) => void) => subscribe('sync:updated', cb),
  onGameUpdated: (cb: (p: any) => void) => subscribe('game:updated', cb),
  onGcalUpdated: (cb: (p: any) => void) => subscribe('gcal:updated', cb)
}

contextBridge.exposeInMainWorld('api', api)

export type LifeOsApi = typeof api
