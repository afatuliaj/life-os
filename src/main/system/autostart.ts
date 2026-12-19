import { app } from 'electron'

// Only meaningful for the packaged app; in dev process.execPath is electron.exe.
export function applyAutostart(enabled: boolean): void {
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: enabled, path: process.execPath, args: [] })
}
