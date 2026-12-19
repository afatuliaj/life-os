import { config } from 'dotenv'
import { app } from 'electron'
import { existsSync } from 'fs'
import { dirname, join, parse, resolve } from 'path'

// Where to look for the secrets (.env + a credentials/ folder), in priority order. Portable
// locations come first so the app works on ANY machine once you drop the files in — either the
// app's per-user data folder (%APPDATA%/life-os, same place as life-os-data.json), right next to
// the executable, or the workspace-level .secrets folder during local development. The token never
// leaves the main process.
function workspaceSecrets(): string | null {
  let current = resolve(app.getAppPath())
  const root = parse(current).root
  while (current !== root) {
    if (
      existsSync(join(current, 'AGENTS.md')) &&
      existsSync(join(current, '.codex', 'config.toml'))
    ) {
      return join(current, '.secrets')
    }
    current = dirname(current)
  }
  return null
}

function secretRoots(): string[] {
  const roots: string[] = []
  try {
    roots.push(app.getPath('userData'))
  } catch {
    /* app not ready yet */
  }
  try {
    roots.push(dirname(app.getPath('exe')))
  } catch {
    /* ignore */
  }
  const workspace = workspaceSecrets()
  if (workspace) roots.push(workspace)
  return roots
}

// The credentials directory is whichever root actually holds gmail_credentials.json (the app also
// writes gcal_token.json back into it). Falls back to the per-user data folder so a fresh OAuth on a
// new machine still has somewhere to save.
function credDir(): string {
  for (const root of secretRoots()) {
    if (existsSync(join(root, 'credentials', 'gmail_credentials.json'))) {
      return join(root, 'credentials')
    }
  }
  try {
    return join(app.getPath('userData'), 'credentials')
  } catch {
    const workspace = workspaceSecrets()
    return workspace ? join(workspace, 'credentials') : join('.', '.secrets', 'credentials')
  }
}

let loaded = false

export function loadEnv(): void {
  if (loaded) return
  for (const root of secretRoots()) {
    const p = join(root, '.env')
    if (existsSync(p)) {
      config({ path: p })
      break
    }
  }
  loaded = true
}

export function getNotionKey(): string {
  return process.env.NOTION_API_KEY ?? ''
}

export function getCompanyDbId(): string {
  return process.env.NOTION_TASKS_DB_ID ?? ''
}

export function getPersonalDbId(): string {
  return process.env.NOTION_PERSONAL_TASKS_DB_ID ?? ''
}

// Optional separate token for a personal DB in another workspace; falls back to the shared key.
export function getPersonalNotionKey(): string {
  return process.env.NOTION_PERSONAL_API_KEY ?? getNotionKey()
}

// Optional Notion person id used to filter work tasks assigned to the primary user.
export function getAlexUserId(): string {
  return process.env.NOTION_USER_ID ?? process.env.ALEX_NOTION_USER_ID ?? ''
}

// ---- Google Calendar (read-only) --------------------------------------------
// Reuses the existing installed OAuth client (gmail_credentials.json); the calendar token is stored
// alongside it. Resolved via credDir() so it's portable across machines (see secretRoots above).

export function getGcalClientPath(): string {
  return join(credDir(), 'gmail_credentials.json')
}

export function getGcalTokenPath(): string {
  return join(credDir(), 'gcal_token.json')
}

export const GCAL_SCOPES = ['https://www.googleapis.com/auth/calendar.readonly']
