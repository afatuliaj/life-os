// Small local-time date helpers, dependency-free, safe in main and renderer.

export function toDateStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayStr(): string {
  return toDateStr(new Date())
}

export function toMonthStr(d: Date): string {
  return toDateStr(d).slice(0, 7) // yyyy-MM
}

export function parseDateStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

export function daysBetween(a: string, b: string): number {
  const da = parseDateStr(a).getTime()
  const dbt = parseDateStr(b).getTime()
  return Math.round((dbt - da) / 86400000)
}

// Extract the local yyyy-MM-dd from an ISO datetime string.
export function isoToDateStr(iso: string | null): string | null {
  if (!iso) return null
  return toDateStr(new Date(iso))
}
