/**
 * The Open Data dashboard's Worker (Phase 2A step 4, dome-docs sprints/SPRINT_OD_OPEN_DATA.md).
 *
 * - `/data/dashboard.json` is the one object the collector publishes, `public/dashboard.json`, read
 *   from the private bucket through the OPEN_DATA binding. GET and HEAD only, and that single key:
 *   nothing under raw/, clean/ or catalog/ can be reached from here.
 * - The page is a static Vite build in ASSETS. Every HTML response gets a fresh CSP nonce, on its
 *   header and on each script in the page (the inline theme script included), and is never cached.
 *   The hashed bundles under /assets/ are served directly (wrangler.jsonc), free and uncounted.
 * - Production is public content and indexable (Francesco's call, 2026-11-27); staging and the
 *   workers.dev hosts send noindex and a robots.txt that disallows everything.
 */

export interface Env {
  ASSETS: Fetcher
  OPEN_DATA: R2Bucket
  /** "true" only in production: the page may be indexed and gets a sitemap. */
  DOME_INDEXABLE?: string
}

export const DASHBOARD_KEY = 'public/dashboard.json'
export const DATA_PATH = '/data/dashboard.json'
export const CANONICAL_ORIGIN = 'https://opendata.domelayer.com'

export const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'nonce-{NONCE}' 'strict-dynamic'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
]

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

/** How long a browser or the edge may reuse the data: it changes at most a few times a day. */
export const DATA_MAX_AGE = 300

export function contentSecurityPolicy(nonce: string): string {
  return CSP_DIRECTIVES.join('; ').replaceAll('{NONCE}', nonce)
}

export function makeNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
}

export function isIndexable(host: string, env: Env): boolean {
  return env.DOME_INDEXABLE === 'true' && !host.endsWith('.workers.dev') && !host.includes('staging')
}

function withHeaders(response: Response, url: URL, env: Env): Response {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(key, value)
  if (!isIndexable(url.host, env)) response.headers.set('X-Robots-Tag', 'noindex')
  return response
}

function text(body: string, status: number, type = 'text/plain; charset=utf-8'): Response {
  return new Response(body, { status, headers: { 'Content-Type': type } })
}

async function dashboard(request: Request, env: Env): Promise<Response> {
  const object = await env.OPEN_DATA.get(DASHBOARD_KEY, { onlyIf: request.headers })
  if (object === null) {
    return new Response(JSON.stringify({ error: 'The dashboard has not been published yet.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '300' },
    })
  }
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': `public, max-age=${DATA_MAX_AGE}`,
    ETag: object.httpEtag,
    'Last-Modified': object.uploaded.toUTCString(),
  })
  // A conditional request that matched: R2 returns the object without a body.
  if (!('body' in object)) return new Response(null, { status: 304, headers })
  return new Response(request.method === 'HEAD' ? null : object.body, { status: 200, headers })
}

export function robots(indexable: boolean): string {
  return indexable ? `User-agent: *\nAllow: /\n\nSitemap: ${CANONICAL_ORIGIN}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'
}

export function sitemap(lastmod: string | null): string {
  const mod = lastmod ? `<lastmod>${lastmod}</lastmod>` : ''
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${CANONICAL_ORIGIN}/</loc>${mod}<changefreq>daily</changefreq></url></urlset>\n`
}

const NOT_FOUND = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Not found, DOME Open Data</title><p>Nothing here. The dashboard is at <a href="/">the home page</a>.</p></html>`

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return withHeaders(new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } }), url, env)
    }
    if (url.pathname === DATA_PATH) return withHeaders(await dashboard(request, env), url, env)
    if (url.pathname === '/robots.txt') return withHeaders(text(robots(isIndexable(url.host, env)), 200), url, env)
    if (url.pathname === '/sitemap.xml') {
      if (!isIndexable(url.host, env)) return withHeaders(text('Not found', 404), url, env)
      const head = await env.OPEN_DATA.head(DASHBOARD_KEY)
      return withHeaders(text(sitemap(head ? head.uploaded.toISOString().slice(0, 10) : null), 200, 'application/xml; charset=utf-8'), url, env)
    }
    if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
      url.pathname = url.pathname.replace(/\/+$/, '')
      return withHeaders(new Response(null, { status: 308, headers: { Location: url.pathname + url.search } }), url, env)
    }

    const asset = await env.ASSETS.fetch(request)
    if (asset.status === 404) {
      const page = text(NOT_FOUND, 404, 'text/html; charset=utf-8')
      page.headers.set('Content-Security-Policy', contentSecurityPolicy(makeNonce()))
      return withHeaders(page, url, env)
    }
    const response = withHeaders(new Response(asset.body, asset), url, env)
    if (!(response.headers.get('Content-Type') ?? '').includes('text/html')) return response

    const nonce = makeNonce()
    response.headers.set('Content-Type', 'text/html; charset=utf-8')
    response.headers.set('Content-Security-Policy', contentSecurityPolicy(nonce))
    response.headers.set('Cache-Control', 'private, no-cache, no-store, max-age=0, must-revalidate')
    response.headers.delete('ETag')
    const addNonce = {
      element(element: Element) {
        element.setAttribute('nonce', nonce)
      },
    }
    return new HTMLRewriter()
      .on('script', addNonce)
      .on('link[rel="modulepreload"]', addNonce)
      .transform(response)
  },
} satisfies ExportedHandler<Env>
