import { areaPath, clip, extreme, guides, linePath, niceTicks, ring, scaleFor, seriesOf } from './geometry'
import { dayMonth, fixed, isMonthly, monthYear, quarterLabel, shortDate, signedPct } from './format'
import type { Chart, KeyFigure, Point } from './types'
import type { QuarterStory } from './story'

/** Decimal places the data itself carries (1.1181 has four), capped so a long float reads sanely. */
export function decimalsOf(points: Point[], cap = 4): number {
  let most = 0
  for (const [, v] of points) {
    const text = String(v)
    const dot = text.indexOf('.')
    if (dot >= 0) most = Math.max(most, text.length - dot - 1)
  }
  return Math.min(most, cap)
}

const SPARK = { width: 160, height: 34, inset: 3 }

export function Sparkline({ figure }: { figure: KeyFigure }) {
  const pts = figure.values
  if (pts.length < 2) return null
  const scale = scaleFor([pts], SPARK)
  return (
    <svg className="od-spark" viewBox={`0 0 ${SPARK.width} ${SPARK.height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path className="od-fade od-band" d={areaPath(pts, scale, SPARK.height)} />
      <path className="od-draw od-s0" d={linePath(pts, scale, figure.unchanged_since !== undefined)} fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

interface Line {
  label: string
  points: Point[]
  step: boolean
  unit: string | null
}

function linesOf(charts: Chart[]): { lines: Line[]; revision: boolean } {
  const lines: Line[] = []
  let revision = false
  for (const chart of charts) {
    for (const s of seriesOf(chart.values)) {
      if (s.name) revision = true
      lines.push({
        label: s.name ? `Published ${shortDate(s.name)}` : chart.label,
        points: s.points,
        step: chart.step === true || chart.step === 'step',
        unit: s.name ? 'percent' : chart.unit ?? null,
      })
    }
  }
  return { lines, revision }
}

const BOX = { width: 420, height: 120, inset: 6 }

/** The chart on an insight card: one line, two to three lines on their own scales, or a revision. */
export function InsightChart({ insight }: { insight: { headline: string; charts: Chart[] } }) {
  const { lines, revision } = linesOf(insight.charts)
  const raw = lines.filter((l) => l.points.length > 0)
  if (!raw.length) return null
  // The first line sets the time window; the others are trimmed to it (a rate keeps its level).
  const lead = raw[0].points
  const windowStart = lead[0][0]
  const windowEnd = lead[lead.length - 1][0]
  const drawable = raw
    .map((l, i) => (i === 0 ? l : { ...l, points: clip(l.points, windowStart, windowEnd, l.step) }))
    .filter((l) => l.points.length > 0)
  const units = new Set(drawable.map((l) => l.unit))
  const shared = revision || units.size === 1
  const end = drawable
    .flatMap((l) => l.points.map(([d]) => d))
    .sort()
    .slice(-1)[0]
  const start = drawable
    .flatMap((l) => l.points.map(([d]) => d))
    .sort()[0]
  const sharedScale = shared ? scaleFor(drawable.map((l) => l.points), BOX) : null
  const monthly = isMonthly(drawable[0].points)
  const label = (iso: string) => (revision ? quarterOrMonth(iso, drawable[0].points) : monthly ? monthYear(iso) : dayMonth(iso))
  const decimals = revision ? 2 : decimalsOf(drawable[0].points)
  const fmt = (v: number) => (revision ? signedPct(v, 2) : fixed(v, decimals))

  const paths = drawable.map((line, i) => {
    // Lines with different units each get their own scale, so a rate and a price both fill the box.
    const scale = sharedScale ?? scaleFor([line.points], BOX, undefined, drawable.map((l) => l.points))
    return {
      key: `${line.label}:${i}`,
      cls: `od-s${Math.min(i, 2)}`,
      d: linePath(line.points, scale, line.step, line.step ? end : undefined),
      area: i === 0 && drawable.length === 1 ? areaPath(line.points, scale, BOX.height) : '',
      last: line.points[line.points.length - 1],
      scale,
    }
  })
  const primary = paths[0]
  const mark = !revision && drawable.length === 1 && primary.last ? ring(primary.scale.x(primary.last[0]), primary.scale.y(primary.last[1]), 4) : ''

  const alt = describeChart(drawable, revision, fmt, label)
  return (
    <figure className="od-chart">
      <div className="od-chart-box">
        <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} preserveAspectRatio="none" role="img" aria-label={alt}>
          <path className="od-grid" d={`M0 ${BOX.height / 3} H${BOX.width} M0 ${(2 * BOX.height) / 3} H${BOX.width}`} vectorEffect="non-scaling-stroke" />
          {sharedScale && revision && sharedScale.min < 0 && sharedScale.max > 0 ? (
            <path className="od-zero" d={guides([0], sharedScale, BOX.width)} vectorEffect="non-scaling-stroke" />
          ) : null}
          {paths.map((p) => (p.area ? <path key={`${p.key}:area`} className="od-fade od-band" d={p.area} /> : null))}
          {paths.map((p, i) => (
            <path key={p.key} className={`od-draw ${p.cls}${i === 2 ? ' od-dashed' : ''}`} d={p.d} fill="none" vectorEffect="non-scaling-stroke" />
          ))}
          {mark ? <path className="od-fade od-mark" d={mark} /> : null}
        </svg>
        {sharedScale ? (
          <>
            <span className="od-axis od-axis-top" aria-hidden="true">{fmt(sharedScale.max)}</span>
            <span className="od-axis od-axis-bottom" aria-hidden="true">{fmt(sharedScale.min)}</span>
          </>
        ) : null}
        <span className="od-axis od-axis-end" aria-hidden="true">{label(end)}</span>
        <span className="od-axis od-axis-start" aria-hidden="true">{label(start)}</span>
      </div>
      {drawable.length > 1 ? (
        <figcaption className="od-legend">
          {drawable.map((l, i) => (
            <span key={`${l.label}:${i}`} className="od-legend-item">
              <span className={`od-swatch od-sw${Math.min(i, 2)}`} aria-hidden="true" />
              {l.label}
            </span>
          ))}
        </figcaption>
      ) : null}
    </figure>
  )
}

function quarterOrMonth(iso: string, points: Point[]): string {
  const months = new Set(points.map(([d]) => Number(d.slice(5, 7))))
  const quarterly = [...months].every((m) => [1, 4, 7, 10].includes(m))
  return quarterly ? quarterLabel(iso) : monthYear(iso)
}

function describeChart(lines: Line[], revision: boolean, fmt: (v: number) => string, label: (iso: string) => string): string {
  return lines
    .map((l) => {
      const first = l.points[0]
      const last = l.points[l.points.length - 1]
      const lo = extreme(l.points, 'min')
      const hi = extreme(l.points, 'max')
      const what = revision ? `Growth by period, ${l.label.toLowerCase()}` : l.label
      return `${what}: ${label(first[0])} to ${label(last[0])}, from ${fmt(first[1])} to ${fmt(last[1])}, low ${fmt(lo[1])} (${label(lo[0])}), high ${fmt(hi[1])} (${label(hi[0])}).`
    })
    .join(' ')
}

const FLAG = { width: 1000, height: 280, inset: 18 }

/** The flagship: one quarter's growth as every publication stated it, as a step chart. */
export function FlagshipChart({ points, story }: { points: Point[]; story: QuarterStory }) {
  const today = points[points.length - 1][0]
  const values = points.map(([, v]) => v)
  const lo = Math.min(0, ...values)
  const hi = Math.max(0, ...values)
  const ticks = niceTicks(lo, hi, 5)
  const scale = scaleFor([points], FLAG, { min: ticks[0], max: ticks[ticks.length - 1] })
  const firstYear = Number(points[0][0].slice(0, 4))
  const lastYear = Number(today.slice(0, 4))
  const years: number[] = []
  const stride = Math.max(1, Math.ceil((lastYear - firstYear) / 6))
  for (let y = firstYear + 1; y <= lastYear; y += stride) years.push(y)
  const pctX = (iso: string) => `${((scale.x(iso) / FLAG.width) * 100).toFixed(2)}%`
  const pctY = (v: number) => `${((scale.y(v) / FLAG.height) * 100).toFixed(2)}%`
  const bandEnd = story.flip ? story.flip[0] : null
  const alt =
    `Step chart of ${story.label} annualised growth by publication date: ${signedPct(story.first[1], 2)} on ${shortDate(story.first[0])}` +
    (story.flip ? `, ${signedPct(story.flip[1], 2)} from ${shortDate(story.flip[0])}` : '') +
    `, lowest ${signedPct(story.lowest[1], 2)} (${shortDate(story.lowest[0])}), highest ${signedPct(story.highest[1], 2)} (${shortDate(story.highest[0])}), ${signedPct(story.latest[1], 2)} in the publication of ${shortDate(story.latest[0])}.`
  const notes = [
    { cls: 'od-note', left: pctX(story.first[0]), top: pctY(story.first[1]), anchor: 'start', date: `${shortDate(story.first[0])}, first estimate`, text: signedPct(story.first[1], 2) },
    ...(story.flip
      ? [{ cls: 'od-note od-note-wide od-note-below', left: pctX(story.flip[0]), top: pctY(story.flip[1]), anchor: 'start', date: `${shortDate(story.flip[0])}, sign turns`, text: signedPct(story.flip[1], 2) }]
      : []),
    { cls: 'od-note', left: pctX(today), top: pctY(story.latest[1]), anchor: 'end', date: `${shortDate(today)}, latest`, text: signedPct(story.latest[1], 2) },
  ]
  return (
    <div className="od-flag-chart">
      <svg viewBox={`0 0 ${FLAG.width} ${FLAG.height}`} preserveAspectRatio="none" role="img" aria-label={alt}>
        {bandEnd ? (
          <rect className="od-band-rect" x={scale.x(story.first[0])} y={0} width={Math.max(0, scale.x(bandEnd) - scale.x(story.first[0]))} height={FLAG.height} />
        ) : null}
        <path className="od-grid" d={guides(ticks.filter((t) => t !== 0), scale, FLAG.width)} vectorEffect="non-scaling-stroke" />
        <path className="od-zero" d={guides([0], scale, FLAG.width)} vectorEffect="non-scaling-stroke" />
        <path className="od-draw od-s0 od-thick" d={linePath(points, scale, true, today)} fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
      {ticks.map((t) => (
        <span key={`y${t}`} className="od-axis od-axis-y" style={{ top: `calc(${pctY(t)} - 16px)` }} aria-hidden="true">
          {t > 0 ? '+' : ''}
          {t}%
        </span>
      ))}
      {years.map((y) => (
        <span key={`x${y}`} className="od-axis od-axis-x" style={{ left: `calc(${pctX(`${y}-01-01`)} - 14px)` }} aria-hidden="true">
          {y}
        </span>
      ))}
      {notes.map((n) => (
        <div
          key={n.date}
          // A note near the top edge sits below its point, so it never leaves the chart.
          className={`${n.cls} od-fade${n.anchor === 'end' ? ' od-note-end' : ''}${parseFloat(n.top) < 30 ? ' od-note-below' : ''}`}
          style={{ left: n.left, top: n.top }}
          aria-hidden="true"
        >
          <span className="od-note-date">{n.date}</span>
          <span className="od-note-text">{n.text}</span>
        </div>
      ))}
    </div>
  )
}

