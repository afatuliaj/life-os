import { Client } from '@notionhq/client'

// Property map discovered by name/type, mirroring the Tasks Bot's approach
// (bot.py _find_by_name / _find_by_type) so the app tolerates schema differences.
export interface DbSchema {
  titleProp: string
  dueProp: string | null
  statusProp: string | null
  statusType: 'status' | 'select' | null
  dayProp: string | null
  assigneeProp: string | null
  skillProp: string | null
  pointsProp: string | null
  completionProp: string | null
  completionType: 'status' | 'select' | null
  recurrenceProp: string | null
  recurrenceGroupProp: string | null
  raw: Record<string, any>
}

function findByType(props: Record<string, any>, type: string): string | null {
  for (const [name, def] of Object.entries(props)) {
    if ((def as any).type === type) return name
  }
  return null
}

function findByNames(props: Record<string, any>, names: string[]): string | null {
  const lower = Object.keys(props).reduce<Record<string, string>>((acc, k) => {
    acc[k.toLowerCase()] = k
    return acc
  }, {})
  for (const n of names) {
    const hit = lower[n.toLowerCase()]
    if (hit) return hit
  }
  return null
}

export class NotionClient {
  private client: Client

  constructor(token: string) {
    this.client = new Client({ auth: token, notionVersion: '2022-06-28' })
  }

  raw(): Client {
    return this.client
  }

  async getSchema(dbId: string): Promise<DbSchema> {
    const db: any = await this.client.databases.retrieve({ database_id: dbId })
    const props: Record<string, any> = db.properties ?? {}

    const statusProp = findByNames(props, ['Status'])
    const completionProp = findByNames(props, ['Completion'])
    const recurrenceProp = findByNames(props, ['Recurrence'])

    return {
      titleProp: findByType(props, 'title') ?? 'Name',
      dueProp: findByNames(props, ['Due Date', 'Due', 'Date', 'When']) ?? findByType(props, 'date'),
      statusProp,
      statusType: statusProp ? (props[statusProp].type as any) : null,
      dayProp: findByNames(props, ['Day']),
      assigneeProp: findByNames(props, ['Assignee', 'Owner', 'Person']),
      skillProp: findByNames(props, ['Skill', 'Category']),
      pointsProp: findByNames(props, ['Points', 'Point', 'XP']),
      completionProp,
      completionType: completionProp ? (props[completionProp].type as any) : null,
      recurrenceProp,
      recurrenceGroupProp: findByNames(props, ['Recurrence Group', 'RecurrenceGroup', 'Recurrence ID']),
      raw: props
    }
  }

  // Query a database, following pagination. Optional filter/sorts pass through.
  async query(dbId: string, filter?: any, sorts?: any): Promise<any[]> {
    const results: any[] = []
    let cursor: string | undefined = undefined
    do {
      const res: any = await this.client.databases.query({
        database_id: dbId,
        start_cursor: cursor,
        page_size: 100,
        ...(filter ? { filter } : {}),
        ...(sorts ? { sorts } : {})
      })
      results.push(...res.results)
      cursor = res.has_more ? res.next_cursor : undefined
    } while (cursor)
    return results
  }

  async createPage(dbId: string, properties: Record<string, any>): Promise<any> {
    return this.client.pages.create({ parent: { database_id: dbId }, properties })
  }

  async updatePage(pageId: string, properties: Record<string, any>): Promise<any> {
    return this.client.pages.update({ page_id: pageId, properties })
  }

  async archivePage(pageId: string): Promise<any> {
    return this.client.pages.update({ page_id: pageId, archived: true })
  }

  // Restore an archived page (undo of a delete). Notion keeps archived pages for ~30 days.
  async unarchivePage(pageId: string): Promise<any> {
    return this.client.pages.update({ page_id: pageId, archived: false })
  }

  // Add missing properties to a database (additive; used to provision the personal DB).
  async ensureProperties(dbId: string, properties: Record<string, any>): Promise<any> {
    return this.client.databases.update({ database_id: dbId, properties } as any)
  }
}
