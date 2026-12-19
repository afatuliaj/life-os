import { NotionClient } from './client'
import { getNotionKey, getCompanyDbId, getPersonalDbId, getPersonalNotionKey } from '../config/env'
import type { SourceId } from '@shared/types'

export interface NotionSource {
  id: SourceId
  label: string
  dbId: string
  client: NotionClient
  gamified: boolean // only personal tasks earn points/XP/penalties
}

let sources: NotionSource[] | null = null

export function getSources(): NotionSource[] {
  if (sources) return sources
  sources = [
    {
      id: 'company',
      label: 'Simplicity',
      dbId: getCompanyDbId(),
      client: new NotionClient(getNotionKey()),
      gamified: false
    },
    {
      id: 'personal',
      label: 'Personal',
      dbId: getPersonalDbId(),
      client: new NotionClient(getPersonalNotionKey()),
      gamified: true
    }
  ]
  return sources
}

export function getSource(id: SourceId): NotionSource | undefined {
  return getSources().find((s) => s.id === id)
}

export function sourcesConfigured(): boolean {
  return getNotionKey().length > 0
}
