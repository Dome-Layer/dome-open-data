/**
 * Chart geometry: SVG path strings from dated values. Pure functions, so they are tested without a
 * browser. Charts are drawn as inline SVG (no chart library, nothing loaded from elsewhere, which
 * keeps the CSP strict) and stretch to their box with preserveAspectRatio="none"; strokes use
 * vector-effect="non-scaling-stroke" so lines keep their width.
 */

import type { Point } from './types'

const r1 = (n: number) => Math.round(n * 10) / 10

/** Days since 1970 for an ISO date, so dated points sit at their real distance apart. */
export function dayNumber(iso: string): number {
  return Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000
}

export interface Scale {
  x: (iso: string) => number
  y: (v: number) => number
  min: number
  max: number
}

export interface Box {
  width: number
  height: number
  /** Space kept free above and below the line, in viewBox units. */
  inset?: number
}

/**
 * The points of a series inside [start, end]. A step series (a rate) also keeps the level it held
 * on `start`, so it does not appear to begin mid-chart.
 */
export function clip(points: Point[], start: string, end: string, step = false): Point[] {
  const inside = points.filter(([d]) => d >= start && d <= end)
  if (step) {
    const before = points.filter(([d]) => d < start)
    if (before.length && (!inside.length || inside[0][0] > start)) inside.unshift([start, before[before.length - 1][1]])
  }
  return inside
}

/**
 * A scale for one or more series sharing one axis. `timeFrom`, when given, sets the time axis
 * instead, so lines on their own value scales still line up in time.
 */
export function scaleFor(series: Point[][], box: Box, domain?: { min?: number; max?: number }, timeFrom?: Point[][]): Scale {
  const all = series.flat()
  const days = (timeFrom ?? series).flat().map(([d]) => dayNumber(d))
  const values = all.map(([, v]) => v)
  const first = Math.min(...days)
  const last = Math.max(...days)
  let min = domain?.min ?? Math.min(...values)
  let max = domain?.max ?? Math.max(...values)
  if (min === max) {
    // A flat line sits in the middle rather than on an edge.
    const pad = Math.abs(min) * 0.05 || 1
    min -= pad
    max += pad
  }
  const inset = box.inset ?? 4
  const span = last - first || 1
  return {
    x: (iso) => 2 + ((dayNumber(iso) - first) / span) * (box.width - 4),
    y: (v) => inset + ((max - v) / (max - min)) * (box.height - 2 * inset),
    min,
    max,
  }
}

/** A line through the points; `step` holds each value until the next date (a policy rate). */
export function linePath(points: Point[], scale: Scale, step = false, endIso?: string): string {
  if (!points.length) return ''
  let d = `M${r1(scale.x(points[0][0]))} ${r1(scale.y(points[0][1]))}`
  for (let i = 1; i < points.length; i++) {
    const [iso, v] = points[i]
    d += step ? ` H${r1(scale.x(iso))} V${r1(scale.y(v))}` : ` L${r1(scale.x(iso))} ${r1(scale.y(v))}`
  }
  if (step && endIso) d += ` H${r1(scale.x(endIso))}`
  return d
}

/** The line closed down to the bottom of the box, for the soft band under a sparkline. */
export function areaPath(points: Point[], scale: Scale, height: number): string {
  if (points.length < 2) return ''
  const line = linePath(points, scale)
  const lastX = r1(scale.x(points[points.length - 1][0]))
  const firstX = r1(scale.x(points[0][0]))
  return `${line} L${lastX} ${height} L${firstX} ${height} Z`
}

/** A small circle as a path, for marking a point. */
export function ring(x: number, y: number, r: number): string {
  return `M${r1(x - r)} ${r1(y)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`
}

/** Horizontal guide lines at the given values. */
export function guides(values: number[], scale: Scale, width: number): string {
  return values.map((v) => `M0 ${r1(scale.y(v))} H${width}`).join(' ')
}

/** Round ticks that cover [min, max] (the outer ones may sit just beyond it), about `count` steps. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  const span = max - min
  if (!(span > 0)) return [min]
  const raw = span / count
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => span / s <= count) ?? raw
  const ticks: number[] = []
  const last = Math.ceil(max / step - 1e-9) * step
  for (let t = Math.floor(min / step + 1e-9) * step; t <= last + step * 1e-9; t += step) ticks.push(Number(t.toFixed(10)))
  return ticks
}

/** The point with the lowest or highest value (the first one, on a tie). */
export function extreme(points: Point[], which: 'min' | 'max'): Point {
  return points.reduce((best, p) => ((which === 'min' ? p[1] < best[1] : p[1] > best[1]) ? p : best), points[0])
}

/** The values of a chart block: a single series, or one series per publication for a revision. */
export function seriesOf(values: Point[] | Record<string, Point[]>): { name: string | null; points: Point[] }[] {
  if (Array.isArray(values)) return [{ name: null, points: values }]
  return Object.keys(values)
    .sort()
    .map((name) => ({ name, points: values[name] }))
}
