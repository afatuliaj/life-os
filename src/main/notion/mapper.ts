import type { DbSchema } from './client'
import type { NotionSource } from './sources'
import type { Task, TaskInput, Completion, RecurrenceFreq } from '@shared/types'
import { SKILLS, skillDef, type SkillId } from '@shared/constants'
import { getAlexUserId } from '../config/env'

const DONE_STATUSES = new Set(['done', 'complete', 'completed', 'shipped', 'archived', 'closed'])

function readPeople(props: any, prop: string | null): { id: string; name: string }[] {
  if (!prop) return []
  const arr = props?.[prop]?.people ?? []
  return arr.map((p: any) => ({ id: p?.id, name: p?.name ?? '' })).filter((p: any) => p.id)
}

// Legacy Notion "Skill" select values (from the old 7-skill model) → new skills.
const LEGACY_SKILL_ALIASES: Record<string, SkillId> = {
  strength: 'physical',
  fitness: 'physical',
  health: 'physical',
  mental: 'physical',
  'mental health': 'physical'
}

function skillFromName(name: string | null | undefined): SkillId | null {
  if (!name) return null
  const n = name.trim().toLowerCase()
  const hit = SKILLS.find((s) => s.label.toLowerCase() === n || s.id === n)
  if (hit) return hit.id
  return LEGACY_SKILL_ALIASES[n] ?? null
}

function readTitle(props: any, titleProp: string): string {
  const arr = props?.[titleProp]?.title ?? []
  return arr.map((t: any) => t.plain_text ?? '').join('').trim()
}

function readSelect(props: any, prop: string | null, type: 'select' | 'status' = 'select'): string | null {
  if (!prop) return null
  const val = props?.[prop]?.[type]
  return val?.name ?? null
}

function readRichText(props: any, prop: string | null): string | null {
  if (!prop) return null
  const arr = props?.[prop]?.rich_text ?? []
  const s = arr.map((t: any) => t.plain_text ?? '').join('').trim()
  return s.length ? s : null
}

const VALID_COMPLETION: Completion[] = ['Pending', 'Completed', 'Not completed', 'Waived']
const VALID_RECUR: RecurrenceFreq[] = ['None', 'Daily', 'Weekly', 'Weekday', 'Monthly']

export function pageToTask(page: any, schema: DbSchema, source: NotionSource): Task {
  const props = page.properties ?? {}
  const due = schema.dueProp ? props[schema.dueProp]?.date : null

  const rawCompletion = schema.completionProp
    ? readSelect(props, schema.completionProp, (schema.completionType as any) ?? 'select')
    : null
  const completion: Completion =
    (VALID_COMPLETION.includes(rawCompletion as Completion) ? (rawCompletion as Completion) : null) ??
    'Pending'

  const rawRecur = readSelect(props, schema.recurrenceProp)
  const recurrence: RecurrenceFreq = VALID_RECUR.includes(rawRecur as RecurrenceFreq)
    ? (rawRecur as RecurrenceFreq)
    : 'None'

  const pointsVal = schema.pointsProp ? props[schema.pointsProp]?.number : null

  // assignment + Notion "done" state (company reads Assignee people + Status; personal is Alex's)
  const people = readPeople(props, schema.assigneeProp)
  const assignedToAlex = source.id === 'company' ? people.some((p) => p.id === getAlexUserId()) : true
  // shown on the calendar / inbox: personal, or company assigned to Alex or Simplicity Group
  const mine =
    source.id !== 'company'
      ? true
      : people.some((p) => p.id === getAlexUserId() || /alex|simplicity/i.test(p.name))
  const statusName = schema.statusProp
    ? readSelect(props, schema.statusProp, (schema.statusType as any) ?? 'status')
    : null
  const notionDone =
    source.id === 'company'
      ? statusName
        ? DONE_STATUSES.has(statusName.trim().toLowerCase())
        : false
      : completion === 'Completed'

  return {
    id: page.id,
    source: source.id,
    title: readTitle(props, schema.titleProp) || '(untitled)',
    skill: skillFromName(readSelect(props, schema.skillProp)),
    points: typeof pointsVal === 'number' ? pointsVal : 0,
    completion,
    start: due?.start ?? null,
    end: due?.end ?? null,
    recurrence,
    recurrenceGroup: readRichText(props, schema.recurrenceGroupProp),
    lastEditedTime: page.last_edited_time ?? null,
    assignedToAlex,
    mine,
    notionDone
  }
}

// Build Notion properties for a create/update. Only writes properties the schema exposes.
export function taskInputToProps(
  input: Partial<TaskInput> & { completion?: Completion; recurrenceGroup?: string | null },
  schema: DbSchema
): Record<string, any> {
  const props: Record<string, any> = {}

  if (input.title !== undefined) {
    props[schema.titleProp] = { title: [{ text: { content: input.title } }] }
  }

  if (input.start !== undefined && schema.dueProp) {
    props[schema.dueProp] = {
      date: input.start ? { start: input.start, end: input.end ?? null } : null
    }
  }

  if (input.skill !== undefined && schema.skillProp) {
    props[schema.skillProp] = input.skill ? { select: { name: skillDef(input.skill).label } } : { select: null }
  }

  if (input.points !== undefined && schema.pointsProp) {
    props[schema.pointsProp] = { number: input.points ?? null }
  }

  if (input.completion !== undefined && schema.completionProp) {
    const key = (schema.completionType as any) ?? 'select'
    props[schema.completionProp] = { [key]: { name: input.completion } }
  }

  if (input.recurrence !== undefined && schema.recurrenceProp) {
    props[schema.recurrenceProp] = { select: { name: input.recurrence } }
  }

  if (input.recurrenceGroup !== undefined && schema.recurrenceGroupProp) {
    props[schema.recurrenceGroupProp] = {
      rich_text: input.recurrenceGroup ? [{ text: { content: input.recurrenceGroup } }] : []
    }
  }

  return props
}
