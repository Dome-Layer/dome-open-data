// @vitest-environment node
import { describe, expect, it } from 'vitest'
import worker, { contentSecurityPolicy, DASHBOARD_KEY, type Env, isIndexable, robots } from './index'

/** A stand-in for the bucket that records every key asked for. */
function bucket(body: string | null) {
  const asked: string[] = []
  const uploaded = new Date('2026-11-26T15:27:20Z')
  const object = body === null ? null : { httpEtag: '"abc"', uploaded, body: new Response(body).body }
  return {
    asked,
    binding: {
      get: async (key: string) => {
        asked.push(key)
        return object
      },
      head: async (key: string) => {
        asked.push(key)
        return object ? { uploaded } : null
      },
    } as unknown as R2Bucket,
  }
}

function env(body: string | null, indexable: boolean) {
  const b = bucket(body)
  const e: Env = {
    OPEN_DATA: b.binding,
    ASSETS: { fetch: async () => new Response('asset', { headers: { 'Content-Type': 'text/css' } }) } as unknown as Fetcher,
    DOME_INDEXABLE: indexable ? 'true' : 'false',
  }
  return { e, asked: b.asked }
}

const call = (url: string, e: Env, method = 'GET') => worker.fetch(new Request(url, { method }), e)

describe('the data route', () => {
  it('serves the one published object, cacheable for a few minutes', async () => {
    const { e, asked } = env('{"as_of":"x"}', true)
    const r = await call('https://opendata.domelayer.com/data/dashboard.json', e)
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('{"as_of":"x"}')
    expect(r.headers.get('Content-Type')).toContain('application/json')
    expect(r.headers.get('Cache-Control')).toBe('public, max-age=300')
    expect(asked).toEqual([DASHBOARD_KEY])
  })

  it('cannot reach any other key in the bucket', async () => {
    const { e, asked } = env('{}', true)
    for (const path of ['/data/../clean/x.parquet', '/data/ledger.json', '/catalog/runs/x', '/raw/x']) {
      await call(`https://opendata.domelayer.com${path}`, e)
    }
    expect(asked.every((k) => k === DASHBOARD_KEY)).toBe(true)
  })

  it('answers 503, not an empty page, before the first publication', async () => {
    const { e } = env(null, true)
    const r = await call('https://opendata.domelayer.com/data/dashboard.json', e)
    expect(r.status).toBe(503)
    expect(r.headers.get('Cache-Control')).toBe('no-store')
  })

  it('refuses anything but GET and HEAD', async () => {
    const { e } = env('{}', true)
    const r = await call('https://opendata.domelayer.com/data/dashboard.json', e, 'POST')
    expect(r.status).toBe(405)
  })
})

describe('indexing', () => {
  it('lets production be indexed and keeps staging and workers.dev out', () => {
    const prod = env('{}', true).e
    expect(isIndexable('opendata.domelayer.com', prod)).toBe(true)
    expect(isIndexable('dome-open-data-web.example.workers.dev', prod)).toBe(false)
    expect(isIndexable('opendata.staging.domelayer.com', env('{}', false).e)).toBe(false)
  })

  it('sends noindex on staging and a robots.txt that disallows everything', async () => {
    const { e } = env('{}', false)
    const r = await call('https://opendata.staging.domelayer.com/robots.txt', e)
    expect(r.headers.get('X-Robots-Tag')).toBe('noindex')
    expect(await r.text()).toBe(robots(false))
  })

  it('gives production a sitemap and no noindex', async () => {
    const { e } = env('{}', true)
    const r = await call('https://opendata.domelayer.com/sitemap.xml', e)
    expect(r.status).toBe(200)
    expect(r.headers.get('X-Robots-Tag')).toBeNull()
    expect(await r.text()).toContain('<loc>https://opendata.domelayer.com/</loc><lastmod>2026-11-26</lastmod>')
  })

  it('has no sitemap on staging', async () => {
    const { e } = env('{}', false)
    expect((await call('https://opendata.staging.domelayer.com/sitemap.xml', e)).status).toBe(404)
  })
})

describe('the CSP', () => {
  it('allows scripts only by nonce and loads nothing from elsewhere', () => {
    const csp = contentSecurityPolicy('N0NCE')
    expect(csp).toContain("script-src 'nonce-N0NCE' 'strict-dynamic'")
    expect(csp).toContain("default-src 'self'")
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).not.toMatch(/https?:\/\//)
  })

  it('puts the security headers on every response', async () => {
    const { e } = env('{}', true)
    const r = await call('https://opendata.domelayer.com/assets/x.css', e)
    expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(r.headers.get('X-Frame-Options')).toBe('DENY')
  })
})
