import { describe, expect, it } from 'vitest'
import sample from './fixtures/dashboard.sample.json'
import { decimalsOf } from './Charts'
import { longDate, monthYear, quarterLabel, signedPct, size, stamp } from './format'
import { clip, linePath, niceTicks, scaleFor, seriesOf } from './geometry'
import { lastDays, runRows } from './runs'
import { quarterStory } from './story'
import type { Dashboard, Point } from './types'

const data = sample as unknown as Dashboard

describe('format', () => {
  it('writes dates the way the checked insight text does', () => {
    expect(longDate('2026-11-25')).toBe('25 November 2026')
    expect(monthYear('2026-09-01')).toBe('Sep 2026')
    expect(quarterLabel('2008-04-01')).toBe('Q2 2008')
    expect(stamp('2026-11-26T15:27:20Z')).toBe('26 Nov 2026, 15:27 UTC')
  })

  it('signs percentages with a plain hyphen, never a dash', () => {
    expect(signedPct(-1.6962, 2)).toBe('-1.70%')
    expect(signedPct(0.5974, 2)).toBe('+0.60%')
    expect(signedPct(-0.001, 2)).toBe('0.00%')
  })

  it('reads the store size in GiB', () => {
    expect(size(189_743_224)).toBe('0.18 GiB')
  })
})

describe('geometry', () => {
  const pts: Point[] = [
    ['2026-01-01', 1],
    ['2026-01-11', 3],
  ]

  it('places dated points at their real distance and inside the box', () => {
    const s = scaleFor([pts], { width: 100, height: 50, inset: 5 })
    expect(s.x('2026-01-01')).toBe(2)
    expect(s.x('2026-01-11')).toBe(98)
    expect(s.y(3)).toBe(5)
    expect(s.y(1)).toBe(45)
  })

  it('draws a step line that holds each level until the next date', () => {
    const s = scaleFor([pts], { width: 100, height: 50, inset: 5 })
    expect(linePath(pts, s, true)).toBe('M2 45 H98 V5')
    expect(linePath(pts, s)).toBe('M2 45 L98 5')
  })

  it('keeps the level a rate held when it is trimmed to a later window', () => {
    const rate: Point[] = [
      ['2025-06-11', 2],
      ['2026-06-17', 2.25],
    ]
    expect(clip(rate, '2026-01-01', '2026-09-01', true)).toEqual([
      ['2026-01-01', 2],
      ['2026-06-17', 2.25],
    ])
  })

  it('gives ticks that cover the whole range, the lowest value included', () => {
    expect(niceTicks(-2.7, 0.96, 5)).toEqual([-3, -2, -1, 0, 1])
  })

  it('reads a revision block as one series per publication, oldest first', () => {
    const series = seriesOf({ '2026-11-25': [['2026-07-01', 4.28]], '2026-10-29': [['2026-07-01', 3.37]] })
    expect(series.map((s) => s.name)).toEqual(['2026-10-29', '2026-11-25'])
  })

  it('shows the decimals the data carries', () => {
    expect(decimalsOf([['2026-11-25', 1.0935]])).toBe(4)
    expect(decimalsOf([['2026-09-01', 116.8]])).toBe(1)
  })
})

describe('the flagship story', () => {
  const quarters = data.flagship!.values

  it('tells Q1 2008 as it was measured on 2026-11-17: +0.60% first, negative from 31 July 2009', () => {
    const story = quarterStory(quarters[0])!
    expect(story.headline).toBe('US growth in Q1 2008: +0.60% when first published, -1.70% today')
    expect(story.flip).toEqual(['2009-07-31', expect.closeTo(-0.72, 2)])
    expect(story.sameSignRun).toBe(15)
    expect(story.summary).toContain('kept that sign for 15 publications in a row')
    expect(story.summary).toContain('From 31 July 2009 it read as a contraction (-0.72%)')
  })

  it('says a quarter revised up without a sign change was revised, not flipped', () => {
    const story = quarterStory(quarters[1])!
    expect(story.flip).toBeNull()
    expect(story.summary).toMatch(/^First published on 31 July 2008 at \+1\.89%, revised up to \+2\.40%/)
  })

  it('reads Q4 2008 from -3.80% to -8.47%', () => {
    expect(quarterStory(quarters[3])!.headline).toBe('US growth in Q4 2008: -3.80% when first published, -8.47% today')
  })
})

describe('the run strip', () => {
  it('covers the 14 days ending on the day of the object', () => {
    const days = lastDays('2026-11-26T15:27:20Z', 14)
    expect(days[0]).toBe('2026-11-13')
    expect(days[13]).toBe('2026-11-26')
  })

  it('names sources from the collector and says which are counts only', () => {
    const rows = runRows(data)
    const fx = rows.find((r) => r.id === 'ecb_fx')!
    expect(fx.name).toBe('ECB euro reference exchange rates')
    expect(fx.days).toHaveLength(14)
    expect(rows.find((r) => r.id === 'imf_portwatch')!.valuesPublic).toBe(false)
  })

  it('shows a failure on its day, never hides it', () => {
    const failed = data.runs.filter((r) => r.status === 'failed')
    const rows = runRows(data)
    for (const run of failed) {
      const cell = rows.find((r) => r.id === run.source_id)?.days.find((d) => d.date === run.started_at.slice(0, 10))
      if (cell) expect(cell.failed).toBe(true)
    }
  })

  it('falls back to the source id for an object written before the names were added', () => {
    const old = { ...data, collector: { ...data.collector, sources: undefined } }
    expect(runRows(old).find((r) => r.id === 'ecb_fx')!.name).toBe('ecb_fx')
  })
})
