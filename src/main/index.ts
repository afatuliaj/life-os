import { app, BrowserWindow, shell, protocol, screen } from 'electron'
import { join } from 'path'
import { existsSync } from 'fs'
import { loadEnv } from './config/env'
import { registerIpc } from './ipc'
import { initStore, getDb } from './db/store'
import { initSyncEngine, getSyncEngine } from './notion/syncEngine'
import { startScheduler } from './scheduler/cron'
import { runReconcile } from './scheduler/reconcile'
import { refreshGcalAndEmit } from './gcal'
import { registerMediaProtocol } from './music/protocol'
import { applyAutostart } from './system/autostart'

// Must run before app is ready so the renderer can load media:// audio.
protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }
])

let mainWindow: BrowserWindow | null = null
const getWin = (): BrowserWindow | null => mainWindow

function iconPath(): string | undefined {
  const p = join(app.getAppPath(), 'build', 'icon.png')
  return existsSync(p) ? p : undefined
}

function createWindow(): void {
  // Size to the display work area so the web-contents viewport matches the visible
  // window (avoids the maximize()-on-ready race where the viewport stays at the
  // configured size and layout is offset).
  const primary = screen.getPrimaryDisplay()
  const { x, y, width, height } = primary.workArea

  mainWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    title: 'Life OS',
    icon: iconPath(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  // Reset any persisted zoom so the layout uses true 1:1 device-independent pixels.
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow?.webContents.setZoomFactor(1)
    mainWindow?.webContents.setZoomLevel(0)
    mainWindow?.webContents.setVisualZoomLevelLimits(1, 1)
  })

  // Forward renderer console + failures to the main terminal for debugging.
  mainWindow.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    const src = (sourceId || '').split('/').pop()
    console.log(`[renderer:${level}] ${message}${line ? ` (${src}:${line})` : ''}`)
  })
  mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error(`[renderer] did-fail-load ${code}: ${desc}`)
  })
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    console.error('[renderer] process gone:', details.reason)
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(async () => {
    loadEnv()
    initStore()
    registerMediaProtocol()
    applyAutostart(getDb().meta.settings.autostart)
    await initSyncEngine()
    registerIpc(getWin)
    createWindow()

    // Google Calendar is independent of Notion — load it in parallel so meetings appear
    // within a second or two, not after the (slower) Notion refresh + reconcile chain.
    refreshGcalAndEmit(getWin).catch((err) => console.error('[init] gcal refresh failed:', err))

    // Load Notion data + reconcile in the background so the window shows instantly.
    ;(async () => {
      const engine = getSyncEngine()
      try {
        await engine?.provisionPersonal()
      } catch (err) {
        console.error('[init] provisionPersonal failed:', err)
      }
      try {
        await engine?.refreshAll(getWin)
      } catch (err) {
        console.error('[init] refreshAll failed:', err)
      }
      try {
        await runReconcile(getWin)
      } catch (err) {
        console.error('[init] reconcile failed:', err)
      }
      startScheduler(getWin)
    })()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
