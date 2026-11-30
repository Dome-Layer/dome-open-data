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

  it('reads an evidence key as source and version', () => {
    expect(readLabel('clean/economy/ecb__fx/vintage=2026-11-26/part-0.parquet')).toBe('ecb_fx 2026-11-26')
  })
})
