import { ipcMain, shell, type BrowserWindow } from 'electron'
import { getSyncEngine } from '../notion/syncEngine'
import { getSources, sourcesConfigured } from '../notion/sources'
import { getGameState, waivePenalty, buildSkill, claimQuest } from '../game/rulesEngine'
import { getDb, save, newId } from '../db/store'
import { levelFromXp, SKILL_IDS, FRAME_COSMETICS, type SkillId } from '@shared/constants'
import { listMusic, todaySong, setMusicFolder } from '../music/music'
import { applyAutostart } from '../system/autostart'
import { getGcalEvents, getGcalStatus, refreshGcalAndEmit } from '../gcal'
import type {
  TaskInput,
  SourceInfo,
  Target,
  Reward,
  MissCategory
} from '@shared/types'

export function registerIpc(getWin: () => BrowserWindow | null): void {
  const engine = () => getSyncEngine()

  ipcMain.handle('config:sources', (): SourceInfo[] => {
    const configured = sourcesConfigured()
    return getSources().map((s) => ({ id: s.id, label: s.label, configured }))
  })

  // ---- tasks ----
  ipcMain.handle('tasks:list', () => engine()?.listTasks() ?? [])

  ipcMain.handle('tasks:create', (_e, input: TaskInput) => engine()!.createTask(input))

  ipcMain.handle('tasks:update', (_e, p: { pageId: string; fields: Partial<TaskInput> }) =>
    engine()!.updateTask(p.pageId, p.fields)
  )

  ipcMain.handle('tasks:reschedule', (_e, p: { pageId: string; start: string; end: string }) =>
    engine()!.reschedule(p.pageId, p.start, p.end)
  )

  ipcMain.handle('tasks:changeSource', (_e, p: { pageId: string; input: TaskInput }) =>
    engine()!.changeSource(p.pageId, p.input)
  )

  ipcMain.handle('tasks:complete', (_e, p: { pageId: string }) => engine()!.completeTask(p.pageId))

  ipcMain.handle('tasks:notCompleted', (_e, p: { pageId: string }) =>
    engine()!.markNotCompleted(p.pageId)
  )

  ipcMain.handle(
    'tasks:waive',
    async (_e, p: { pageId: string; category: MissCategory; reasonText: string }) => {
      await engine()?.setWaived(p.pageId)
      return waivePenalty(p.pageId, p.category, p.reasonText)
    }
  )

  ipcMain.handle('tasks:delete', async (_e, p: { pageId: string; scope?: 'this' | 'all' }) => {
    await engine()?.deleteTask(p.pageId, p.scope ?? 'this')
    return { ok: true }
  })

  ipcMain.handle('tasks:undo', async () => (await engine()?.undo()) ?? { ok: false })

  ipcMain.handle('sync:refresh', async () => {
    const changed = (await engine()?.refreshAll(getWin)) ?? []
    return { changed }
  })

  // ---- game state ----
  ipcMain.handle('game:state', () => getGameState())
  ipcMain.handle('game:ledger', () => getDb().ledger.slice().reverse())
  ipcMain.handle('game:missReasons', () => getDb().missReasons.slice().reverse())
  ipcMain.handle('game:history', () => getDb().history.slice().reverse())

  ipcMain.handle('game:addTarget', (_e, p: { skill: SkillId; level: number; name: string }) => {
    const db = getDb()
    const t: Target = {
      id: newId('t'),
      skill: p.skill,
      level: p.level,
      name: p.name,
      achieved: levelFromXp(db.skills[p.skill]?.xp ?? 0).level >= p.level
    }
    db.targets.push(t)
    save()
    return getGameState()
  })

  ipcMain.handle('game:deleteTarget', (_e, p: { id: string }) => {
    const db = getDb()
    db.targets = db.targets.filter((t) => t.id !== p.id)
    save()
    return getGameState()
  })

  ipcMain.handle(
    'game:addReward',
    (_e, p: { skill: SkillId | null; level: number; name: string; imageUrl: string | null; cost?: number }) => {
      const db = getDb()
      const r: Reward = {
        id: newId('r'),
        skill: p.skill,
        level: p.level,
        name: p.name,
        imageUrl: p.imageUrl,
        cost: p.cost && p.cost > 0 ? p.cost : undefined,
        claimed: false,
        revealed: false
      }
      db.rewards.push(r)
      save()
      return getGameState()
    }
  )

  // Buy a Shop item with wallet points.
  ipcMain.handle('game:buyReward', (_e, p: { id: string }) => {
    const db = getDb()
    const r = db.rewards.find((x) => x.id === p.id)
    if (!r || r.claimed || !r.cost || r.cost <= 0) return getGameState()
    if (db.wallet < r.cost) return getGameState() // not enough points
    db.wallet -= r.cost
    r.claimed = true
    r.revealed = true
    db.ledger.push({
      id: newId('l'),
      ts: new Date().toISOString(),
      type: 'reward_spend',
      amount: -r.cost,
      skill: null,
      pageId: null,
      note: `Bought: ${r.name}`
    })
    save()
    return getGameState()
  })

  ipcMain.handle('game:deleteReward', (_e, p: { id: string }) => {
    const db = getDb()
    db.rewards = db.rewards.filter((r) => r.id !== p.id)
    save()
    return getGameState()
  })

  ipcMain.handle('game:markRewardRevealed', (_e, p: { id: string }) => {
    const db = getDb()
    const r = db.rewards.find((x) => x.id === p.id)
    if (r) {
      r.revealed = true
      r.claimed = true
    }
    save()
    return getGameState()
  })

  ipcMain.handle('game:claimQuest', (_e, p: { id: string }) => claimQuest(p.id))

  // ---- avatar frame cosmetics ----
  ipcMain.handle('game:buyFrame', (_e, p: { id: string }) => {
    const db = getDb()
    const c = FRAME_COSMETICS.find((x) => x.id === p.id)
    if (!c || db.cosmetics.owned.includes(c.id) || db.wallet < c.cost) return getGameState()
    db.wallet -= c.cost
    db.cosmetics.owned.push(c.id)
    db.cosmetics.equipped = c.id // auto-equip on purchase
    db.ledger.push({
      id: newId('l'),
      ts: new Date().toISOString(),
      type: 'reward_spend',
      amount: -c.cost,
      skill: null,
      pageId: null,
      note: `Frame: ${c.name}`
    })
    save()
    return getGameState()
  })

  ipcMain.handle('game:equipFrame', (_e, p: { id: string | null }) => {
    const db = getDb()
    if (p.id === null || db.cosmetics.owned.includes(p.id)) {
      db.cosmetics.equipped = p.id
      save()
    }
    return getGameState()
  })

  ipcMain.handle('game:setMonthlyTargets', (_e, p: { targets: Record<string, number> }) => {
    const db = getDb()
    for (const id of SKILL_IDS) {
      if (typeof p.targets[id] === 'number') db.monthlyTargets[id] = p.targets[id]
    }
    save()
    return getGameState()
  })

  // ---- settings + music ----
  ipcMain.handle('settings:get', () => getDb().meta.settings)
  ipcMain.handle('settings:setMusicFolder', (_e, p: { folder: string }) => setMusicFolder(p.folder))
  ipcMain.handle('settings:setAutostart', (_e, p: { enabled: boolean }) => {
    const db = getDb()
    db.meta.settings.autostart = p.enabled
    save()
    applyAutostart(p.enabled)
    return db.meta.settings
  })
  ipcMain.handle('music:list', () => listMusic())
  ipcMain.handle('music:today', () => todaySong())

  // Open an external URL in the user's default browser (used for meeting join links).
  // Only http(s) is allowed — never file:/other schemes from event data.
  ipcMain.handle('shell:openExternal', (_e, p: { url: string }) => {
    try {
      const u = new URL(p.url)
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        shell.openExternal(p.url)
        return { ok: true }
      }
    } catch {
      /* invalid URL */
    }
    return { ok: false }
  })

  // ---- Google Calendar (read-only) ----
  ipcMain.handle('gcal:list', () => getGcalEvents())
  ipcMain.handle('gcal:status', () => getGcalStatus())
  ipcMain.handle('gcal:refresh', async () => {
    await refreshGcalAndEmit(getWin)
    return getGcalEvents()
  })
}
