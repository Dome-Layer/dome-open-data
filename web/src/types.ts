/**
 * The shape of public/dashboard.json, as written by `python -m dome_open_data dashboard`
 * (src/dome_open_data/dashboard.py). Only what the page reads is typed here; anything else in the
 * object is ignored, so the collector can add fields without breaking the page.
 */

/** A dated observation: [ISO date, value]. */
export type Point = [string, number]

export interface ValueBlock {
  source_id: string
  licence: string
  attribution: string
}

export interface KeyFigure extends ValueBlock {
  label: string
  series_id: string
  unit: string
  decimals: number
  latest_period: string
  latest_reading: number
  unchanged_since?: string
  change_pct: number | null
  change_from: string
  vintage: string
  values: Point[]
}

export interface Chart extends ValueBlock {
  series_id: string
  label: string
  unit?: string
  /** True for a rate that holds its level between the days it changes. */
  step?: boolean | string
  /** A list of points, or, for a revision, one list per publication date. */
  values: Point[] | Record<string, Point[]>
}

export interface EvidenceRead {
  key: string
  sha256: string
}

export interface Insight {
  id: string
  detector: string
  tag: string
  headline: string
  body: string
  caveat: string | null
  figures_checked: string
  checked: number
  total: number
  written_by: string
  sources: { source_id: string; name: string; attribution: string }[]
  charts: Chart[]
  evidence: { reads: EvidenceRead[] }
}

export interface FlagshipQuarter {
  quarter: string
  growth_by_publication: Point[]
}

export interface Flagship extends ValueBlock {
  series_id: string
  measure: string
  publications: number
  values: FlagshipQuarter[]
}

export interface Run {
  source_id: string
  status: 'collected' | 'unchanged' | 'failed' | string
  started_at: string
  finished_at: string | null
  vintage: string | null
  rows: number
  error: string | null
}

export interface Dashboard {
  as_of: string
  how: string
  generated: {
    shortlisted: number
    published: number
    dropped: number
    /** 'code' once the collector words the insights itself; absent while an AI model writes them. */
    written_by?: string
    model?: string | null
    writer_error?: string | null
  }
  key_figures: KeyFigure[]
  insights: Insight[]
  /** Public record of an insight that failed its check: which one and how many problems, never its text. */
  dropped: { id: string; tag: string; problems: number; figures_checked: string }[]
  flagship: Flagship | null
  collector: {
    store: { objects: number; bytes: number; free_tier_bytes: number; over_alert: boolean }
    totals: { sources: number; stale: number; paused?: number; vintages: number; series: number; rows_newest_vintage: number }
    stale: unknown[]
    never_collected: unknown[]
    run_history_complete_from: string
    /** Absent in objects written before 2026-11-27; the page falls back to the source id. */
    sources?: { id: string; name: string; cadence: string; stale: boolean; paused?: boolean; values_public: boolean }[]
  }
  runs: Run[]
  attribution: { source_id: string; attribution: string }[]
}
