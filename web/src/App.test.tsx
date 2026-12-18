import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import sample from './fixtures/dashboard.sample.json'
import { Body, readLabel } from './App'
import type { Dashboard } from './types'

const data = sample as unknown as Dashboard

afterEach(cleanup)

describe('the dashboard', () => {
  it('shows every published insight with its check count', () => {
    render(<Body data={data} />)
    for (const insight of data.insights) {
      const card = screen.getByRole('heading', { level: 3, name: insight.headline }).closest('article')!
      expect(within(card).getByText(`Figures checked against the data: ${insight.checked} of ${insight.total}`)).toBeTruthy()
    }
  })

  it('takes counts from the data, never from canvas copy: 29 currencies, not 44', () => {
    const { container } = render(<Body data={data} />)
    expect(container.textContent).toContain('29 currencies')
    expect(container.textContent).not.toContain('44 currencies')
  })

  it('tells the flagship from the data', () => {
    render(<Body data={data} />)
    expect(screen.getByRole('heading', { level: 2, name: 'US growth in Q1 2008: +0.60% when first published, -1.70% today' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Q1 2008' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('leaves the flagship out when there is none, and names a paused source', () => {
    const alfred = { id: 'fred_alfred', name: 'ALFRED', cadence: 'daily', stale: false, paused: true, values_public: false }
    const sources = [...data.collector.sources!.filter((s) => s.id !== alfred.id), alfred]
    const collector = { ...data.collector, sources, totals: { ...data.collector.totals, paused: 1 } }
    const { container } = render(<Body data={{ ...data, flagship: null, collector }} />)
    expect(container.querySelector('.od-flagship')).toBeNull()
    expect(container.querySelector('.od-pill')!.textContent).toBe('Collector healthy · 10 of 10 up to date · 1 paused')
    expect(container.textContent).toContain('ALFRED · daily (paused)')
  })

  it('credits each source once, in the registry wording', () => {
    const { container } = render(<Body data={data} />)
    const text = container.querySelector('.od-attrib')!.textContent!
    expect(text.split('Source: European Central Bank, ECB Data Portal.')).toHaveLength(2)
  })

  it('says so when insights were dropped at the check', () => {
    const withDrop = { ...data, dropped: [{ id: 'x', tag: 'Outlier', problems: 1, figures_checked: 'figures checked: 3 of 4' }] }
    render(<Body data={withDrop} />)
    expect(screen.getByText(/One more insight failed the figure check and was not published/)).toBeTruthy()
  })

  it('says who writes the insights, as the data has it', () => {
    const ai = render(<Body data={data} />).container
    expect(ai.textContent).toContain('Written by AI from')
    expect(ai.textContent).toContain('Insights are written by AI (claude-opus-5-5) and checked by code. They describe')
    cleanup()

    const { shortlisted, published, dropped } = data.generated
    const now = { ...data, generated: { shortlisted, published, dropped, written_by: 'code' } }
    const code = render(<Body data={now} />).container
    expect(code.textContent).toContain('Written by code from')
    expect(code.textContent).toContain('Insights are written and checked by code, without an AI model. They describe')
    expect(code.textContent).not.toMatch(/Claude|by AI/)
  })

  it('reads an evidence key as source and version', () => {
    expect(readLabel('clean/economy/ecb__fx/vintage=2026-11-26/part-0.parquet')).toBe('ecb_fx 2026-11-26')
  })
})
