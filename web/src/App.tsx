import { ToolFooter } from '@dome-layer/dome-ui'
import { useEffect, useState } from 'react'
import { FlagshipChart, InsightChart, Sparkline } from './Charts'
import { Header } from './Header'
import { fixed, gigabytes, grouped, isMonthly, isPercentUnit, periodLabel, shortDate, signedPct, size, stamp } from './format'
import { runRows } from './runs'
import { quarterStory } from './story'
import type { Dashboard, Insight, KeyFigure } from './types'

export const DATA_URL = '/data/dashboard.json'

type Load = { state: 'loading' } | { state: 'ready'; data: Dashboard } | { state: 'error'; message: string }

export function App() {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  useEffect(() => {
    let live = true
    fetch(DATA_URL, { headers: { Accept: 'application/json' } })
      .then(async (r) => {
        if (!r.ok) throw new Error(`The data could not be loaded (HTTP ${r.status}).`)
        return (await r.json()) as Dashboard
      })
      .then((data) => live && setLoad({ state: 'ready', data }))
      .catch((e: unknown) => live && setLoad({ state: 'error', message: e instanceof Error ? e.message : String(e) }))
    return () => {
      live = false
    }
  }, [])

  return (
    <div className="od-page">
      <a className="od-skip" href="#main">
        Skip to the dashboard
      </a>
      <Header />
      {load.state === 'ready' ? (
        <Body data={load.data} />
      ) : (
        <main id="main" className="od-main od-status" aria-busy={load.state === 'loading'}>
          <h1 className="od-h1">What moved, and what it means</h1>
          {load.state === 'loading' ? <p className="od-meta">Loading the latest collection...</p> : <p className="od-error" role="alert">{load.message}</p>}
        </main>
      )}
      <ToolFooter toolName="Open Data" className="od-footer" />
    </div>
  )
}

export function Body({ data }: { data: Dashboard }) {
  const t = data.collector.totals
  const paused = t.paused ?? 0
  const active = t.sources - paused
  const upToDate = active - t.stale
  return (
    <div className="od-layout">
      <main id="main" className="od-main">
        <div className="od-title-row">
          <div className="od-title">
            <h1 className="od-h1">What moved, and what it means</h1>
            <p className="od-meta">
              {grouped(t.series)} series · {t.sources} sources · updated {stamp(data.as_of)}
            </p>
          </div>
          <span className={`od-pill ${t.stale ? 'is-warn' : ''}`}>
            <span className="od-dot" aria-hidden="true">
              <span className="od-pulse" />
            </span>
            {t.stale ? `${t.stale} of ${active} sources overdue` : `Collector healthy · ${upToDate} of ${active} up to date`}
            {paused ? ` · ${paused} paused` : ''}
          </span>
        </div>

        {data.key_figures.length ? (
          <section aria-label="Key figures" className="od-kpis">
            {data.key_figures.map((k, i) => (
              <KeyFigureCard key={k.series_id} figure={k} delay={i} />
            ))}
          </section>
        ) : null}

        <section aria-labelledby="ins-h" className="od-section">
          <div className="od-section-head">
            <h2 id="ins-h" className="od-h2">
              Latest insights
            </h2>
            <span className="od-sub">
              Written by {byCode(data) ? 'code' : 'AI'} from {grouped(t.series)} series, every figure checked {byCode(data) ? 'against the data' : 'by code'}
            </span>
          </div>
          {data.generated.writer_error ? (
            <p className="od-notice" role="status">
              The writer could not be reached on the last run, so only insights checked on an earlier run are shown.
            </p>
          ) : null}
          {data.insights.length ? (
            <div className="od-insights">
              {data.insights.map((ins, i) => (
                <InsightCard key={ins.id} insight={ins} delay={i} />
              ))}
            </div>
          ) : (
            <p className="od-meta">No insight passed its check on the last run.</p>
          )}
          {data.dropped.length ? (
            <p className="od-meta">
              {data.dropped.length === 1 ? 'One more insight' : `${data.dropped.length} more insights`} failed the figure check and
              {data.dropped.length === 1 ? ' was' : ' were'} not published.
            </p>
          ) : null}
        </section>

        {data.flagship ? <FlagshipPanel data={data} /> : null}
      </main>
      <Rail data={data} />
    </div>
  )
}

function keyValue(k: KeyFigure): string {
  return isPercentUnit(k.unit) ? `${fixed(k.latest_reading, 2)}%` : fixed(k.latest_reading, k.decimals)
}

function keyNote(k: KeyFigure): string {
  const monthly = isMonthly(k.values)
  if (k.unchanged_since) return `Unchanged since ${shortDate(k.unchanged_since)}`
  const when = periodLabel(k.latest_period, monthly)
  if (k.change_pct === null) return when
  return `${when} · ${signedPct(k.change_pct)} since ${periodLabel(k.change_from, monthly)}`
}

function KeyFigureCard({ figure, delay }: { figure: KeyFigure; delay: number }) {
  return (
    <div className={`od-card od-rise od-kpi od-d${delay}`}>
      <span className="od-kpi-label">{figure.label}</span>
      <span className="od-kpi-value">{keyValue(figure)}</span>
      <Sparkline figure={figure} />
      <span className="od-kpi-note">{keyNote(figure)}</span>
    </div>
  )
}

/** "ecb_fx 2026-11-26" from clean/economy/ecb__fx/vintage=2026-11-26/part-0.parquet. */
export function readLabel(key: string): string {
  const m = /\/([a-z0-9_]+)\/vintage=(\d{4}-\d{2}-\d{2})\//.exec(key)
  if (m) return `${m[1].replace('__', '_')} ${m[2]}`
  const alfred = /series=([A-Z0-9]+)/.exec(key)
  return alfred ? `ALFRED ${alfred[1]}` : key.split('/').slice(-2).join('/')
}

/** Who words the insights is in the data, so the page is right before and after the collector changes. */
export function byCode(data: Dashboard): boolean {
  return data.generated.written_by === 'code'
}

function InsightCard({ insight, delay }: { insight: Insight; delay: number }) {
  const reads = insight.evidence?.reads ?? []
  const shown = reads.slice(0, 2)
  const sources = insight.sources.map((s) => s.name).join(' · ')
  return (
    <article className={`od-card od-rise od-insight od-d${Math.min(delay + 2, 8)}`}>
      <div className="od-insight-top">
        <span className="od-tag">{insight.tag}</span>
        <span className="od-source">{sources}</span>
      </div>
      <h3 className="od-h3">{insight.headline}</h3>
      <InsightChart insight={insight} />
      <p className="od-body">{insight.body}</p>
      {insight.caveat ? <p className="od-caveat">{insight.caveat}</p> : null}
      <div className="od-evidence">
        {shown.length ? (
          <span>
            Read: {shown.map((r) => `${readLabel(r.key)} · sha256 ${r.sha256.slice(0, 12)}`).join('; ')}
            {reads.length > shown.length ? ` and ${reads.length - shown.length} more` : ''}
          </span>
        ) : null}
        <span className="od-checked">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          Figures checked against the data: {insight.checked} of {insight.total}
        </span>
      </div>
    </article>
  )
}

function FlagshipPanel({ data }: { data: Dashboard }) {
  const flagship = data.flagship!
  const quarters = flagship.values.filter((q) => q.growth_by_publication.length > 0)
  const [index, setIndex] = useState(0)
  const quarter = quarters[Math.min(index, quarters.length - 1)]
  const story = quarter ? quarterStory(quarter) : null
  if (!quarter || !story) return null
  return (
    <section aria-labelledby="pit-h" className="od-card od-flagship od-rise od-d5">
      <div className="od-flag-head">
        <div className="od-flag-copy">
          <span className="od-tag">Revision · what a model would have seen</span>
          <h2 id="pit-h" className="od-h2">
            {story.headline}
          </h2>
          <p className="od-body od-measure">{story.summary}</p>
        </div>
        <div role="group" aria-label="Quarter" className="od-quarters">
          {quarters.map((q, i) => (
            <button
              key={q.quarter}
              type="button"
              className={`od-qbtn ${i === index ? 'is-on' : ''}`}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              {quarterStory(q)?.label}
            </button>
          ))}
        </div>
      </div>
      <FlagshipChart key={quarter.quarter} points={quarter.growth_by_publication} story={story} />
      <p className="od-evidence od-flag-read">
        Read: ALFRED {flagship.series_id.split('.')[2] ?? flagship.series_id}, {grouped(flagship.publications)} published versions · {flagship.measure} · {flagship.licence}
      </p>
    </section>
  )
}

function Rail({ data }: { data: Dashboard }) {
  const { store, totals } = data.collector
  const rows = runRows(data)
  const tiles = [
    { v: grouped(totals.series), l: 'series' },
    { v: grouped(totals.vintages), l: 'dated versions' },
    { v: grouped(store.objects), l: 'files, each checksummed' },
    { v: size(store.bytes), l: `of ${gigabytes(store.free_tier_bytes)} free` },
  ]
  return (
    <aside aria-label="About the data" className="od-rail" id="about">
      <section aria-labelledby="st-h" className="od-rail-section">
        <h2 id="st-h" className="od-eyebrow">
          The store
        </h2>
        <div className="od-tiles">
          {tiles.map((s) => (
            <div key={s.l} className="od-tile">
              <div className="od-tile-v">{s.v}</div>
              <div className="od-tile-l">{s.l}</div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="runs-h" className="od-rail-section">
        <h2 id="runs-h" className="od-eyebrow">
          Every run, last 14 days
        </h2>
        <ul className="od-runs">
          {rows.map((r) => (
            <li key={r.id} className="od-run">
              <span className="od-run-name">
                {r.name}
                {r.cadence ? ` · ${r.cadence}` : ''}
                {r.paused ? ' (paused)' : r.valuesPublic ? '' : ' (counts only)'}
              </span>
              <ol className="od-days" aria-label={`${r.name}, runs by day`}>
                {r.days.map((d) => (
                  <li
                    key={d.date}
                    title={d.text}
                    className={`od-day${d.collected ? ' is-new' : ''}${d.unchanged && !d.collected ? ' is-same' : ''}${d.failed ? ' is-failed' : ''}`}
                  >
                    <span className="od-visually-hidden">{d.text}</span>
                    {d.failed ? <span aria-hidden="true">×</span> : null}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
        <div className="od-legend">
          <span className="od-legend-item">
            <span className="od-key is-new" aria-hidden="true" />
            New version
          </span>
          <span className="od-legend-item">
            <span className="od-key is-same" aria-hidden="true" />
            Nothing new
          </span>
          <span className="od-legend-item">
            <span className="od-key-x" aria-hidden="true">
              ×
            </span>
            Failed
          </span>
        </div>
        <p className="od-small">Run history is complete from {shortDate(data.collector.run_history_complete_from)}.</p>
      </section>

      <section aria-labelledby="how-h" className="od-rail-section">
        <h2 id="how-h" className="od-eyebrow">
          How an insight is made
        </h2>
        <ol className="od-how">
          {[
            ['Collect.', 'Each source on its schedule, a dated version, a checksum per file. Nothing is overwritten.'],
            ['Scan.', 'Code compares every series with its past: moves, records, breaks, revisions.'],
            [
              'Write.',
              byCode(data)
                ? 'Code puts the strongest few into fixed sentences. No AI writes them.'
                : 'Claude writes up the strongest few, from that shortlist only.',
            ],
            ['Check.', 'Code recomputes every figure in the text. One mismatch and the insight is dropped.'],
          ].map(([title, body], i) => (
            <li key={title}>
              <span className="od-step" aria-hidden="true">
                {i + 1}
              </span>
              <span>
                <strong>{title}</strong> {body}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="od-attrib">
        <p>
          {[...new Set(data.attribution.map((a) => a.attribution))].join(' ')}
        </p>
        <p>
          {byCode(data)
            ? 'Insights are written and checked by code, without an AI model.'
            : `Insights are written by AI (${data.generated.model ?? 'a Claude model'}) and checked by code.`}{' '}
          They describe the data; they are not advice.
        </p>
      </div>
    </aside>
  )
}
