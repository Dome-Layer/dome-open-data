/**
 * The words around the flagship chart, derived from the data rather than written by hand, so they
 * stay true for every quarter and every new publication. Nothing here calls a model: each sentence
 * is a template filled with values read straight from the series.
 */

import { longDate, quarterLabel, signedPct } from './format'
import type { FlagshipQuarter, Point } from './types'

export interface QuarterStory {
  label: string
  first: Point
  latest: Point
  /** The first publication whose sign differs from the first estimate, if any. */
  flip: Point | null
  /** How many publications in a row kept the first estimate's sign. */
  sameSignRun: number
  lowest: Point
  highest: Point
  headline: string
  summary: string
}

const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0)
const pct = (v: number) => signedPct(v, 2)

export function quarterStory(q: FlagshipQuarter): QuarterStory | null {
  const line = q.growth_by_publication
  if (!line.length) return null
  const label = quarterLabel(q.quarter)
  const first = line[0]
  const latest = line[line.length - 1]
  let sameSignRun = 0
  while (sameSignRun < line.length && sign(line[sameSignRun][1]) === sign(first[1])) sameSignRun++
  const flip = sameSignRun < line.length ? line[sameSignRun] : null
  const lowest = line.reduce((a, p) => (p[1] < a[1] ? p : a), first)
  const highest = line.reduce((a, p) => (p[1] > a[1] ? p : a), first)

  const headline = `US growth in ${label}: ${pct(first[1])} when first published, ${pct(latest[1])} today`
  const word = (v: number) => (v >= 0 ? 'growth' : 'a contraction')
  let summary: string
  if (flip && sign(latest[1]) !== sign(first[1])) {
    summary =
      `First published on ${longDate(first[0])} as ${word(first[1])}, and kept that sign for ` +
      `${sameSignRun} ${sameSignRun === 1 ? 'publication' : 'publications'} in a row. ` +
      `From ${longDate(flip[0])} it read as ${word(flip[1])} (${pct(flip[1])}). ` +
      `A model fed this quarter before that date and the same model checked today saw two different quarters.`
  } else {
    const direction = latest[1] > first[1] ? 'up' : latest[1] < first[1] ? 'down' : 'back'
    summary =
      `First published on ${longDate(first[0])} at ${pct(first[1])}, revised ${direction} to ` +
      `${pct(latest[1])} across ${line.length} publications. ` +
      `Along the way it read as low as ${pct(lowest[1])} and as high as ${pct(highest[1])}.`
  }
  return { label, first, latest, flip, sameSignRun, lowest, highest, headline, summary }
}
