import { getDb, save } from '../db/store'
import { existsSync, readdirSync } from 'fs'
import { extname, join } from 'path'

const AUDIO_EXT = ['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.flac', '.opus']

// Default location: a `music/` folder inside the app project. Changeable in Settings.
const DEFAULT_FOLDER = './Work/Life OS/music'

export function getMusicFolder(): string {
  return getDb().meta.settings.musicFolder ?? DEFAULT_FOLDER
}

export function setMusicFolder(folder: string) {
  const db = getDb()
  db.meta.settings.musicFolder = folder
  save()
  return db.meta.settings
}

export interface SongRef {
  name: string
  url: string // media:// URL served by the custom protocol (registered in main)
}

export function listMusic(): SongRef[] {
  const folder = getMusicFolder()
  if (!folder || !existsSync(folder)) return []
  try {
    return readdirSync(folder)
      .filter((f) => AUDIO_EXT.includes(extname(f).toLowerCase()))
      .sort()
      .map((f) => ({ name: f, url: `media://track/${encodeURIComponent(f)}` }))
  } catch {
    return []
  }
}

export function todaySong(): SongRef | null {
  const files = listMusic()
  if (!files.length) return null
  const seed = getDb().meta.dailySong?.index ?? 0
  return files[seed % files.length]
}

export function resolveTrackPath(name: string): string {
  return join(getMusicFolder(), name)
}
