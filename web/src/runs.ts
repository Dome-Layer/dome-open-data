/**
 * The run strip: every source's runs over the last days, one cell per day. Failures are shown as
 * they happened, never hidden; a day can carry a failure and a later successful retry at once.
 */

import { dayMonth } from './format'
import type { Dashboard, Run } from './types'

export interface DayCell {
  date: string
  collected: boolean
  unchanged: boolean
  failed: boolean
  /** Spoken and hover text: "26 Nov: new version" and so on. */
  text: string
}

export interface RunRow {
  id: string
  name: string
  cadence: string | null
  valuesPublic: boolean
  paused: boolean
  days: DayCell[]
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** The `count` calendar days (UTC) ending on the day of `asOf`, oldest first. */
export function lastDays(asOf: string, count: number): string[] {
  const end = new Date(`${asOf.slice(0, 10)}T00:00:00Z`)
  const out: string[] = []
  for (let i = count - 1; i >= 0; i--) out.push(isoDay(new Date(end.getTime() - i * 86_400_000)))
  return out
}

function describe(date: string, c: Omit<DayCell, 'date' | 'text'>): string {
  const label = dayMonth(date)
  if (c.failed && c.collected) return `${label}: failed, then a new version on retry`
  if (c.failed && c.unchanged) return `${label}: failed, then nothing new on retry`
  if (c.failed) return `${label}: failed`
  if (c.collected) return `${label}: new version`
  if (c.unchanged) return `${label}: nothing new`
  return `${label}: no run`
}

export function runRows(d: Dashboard, count = 14): RunRow[] {
  const days = lastDays(d.as_of, count)
  const byId = new Map<string, Run[]>()
  for (const run of d.runs) {
    const list = byId.get(run.source_id) ?? []
    list.push(run)
    byId.set(run.source_id, list)
  }
  const known = d.collector.sources ?? []
  const ids = [...new Set([...known.map((s) => s.id), ...byId.keys()])]
  return ids
    .filter((id) => byId.has(id))
    .map((id) => {
      const meta = known.find((s) => s.id === id)
      const runs = byId.get(id) ?? []
      return {
        id,
        name: meta?.name ?? id,
        cadence: meta?.cadence ?? null,
        valuesPublic: meta?.values_public ?? true,
        paused: meta?.paused ?? false,
        days: days.map((date) => {
          const today = runs.filter((r) => r.started_at.slice(0, 10) === date)
          const cell = {
            collected: today.some((r) => r.status === 'collected'),
            unchanged: today.some((r) => r.status === 'unchanged'),
            failed: today.some((r) => r.status === 'failed'),
          }
          return { date, ...cell, text: describe(date, cell) }
        }),
      }
    })
}
