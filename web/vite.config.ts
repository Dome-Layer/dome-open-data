/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { THEME_INIT_SCRIPT } from '@dome-layer/dome-ui/utils'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Local development only: `DASHBOARD_JSON=/path/to/dashboard.json npm run dev` serves that file at
 * /data/dashboard.json, the path the Worker serves from R2 in every deployed environment.
 */
function localDashboard(): Plugin {
  return {
    name: 'local-dashboard-json',
    configureServer(server) {
      server.middlewares.use('/data/dashboard.json', (_req, res) => {
        const path = process.env.DASHBOARD_JSON
        if (!path) {
          res.statusCode = 404
          res.end('Set DASHBOARD_JSON to a local copy of public/dashboard.json')
          return
        }
        res.setHeader('Content-Type', 'application/json')
        res.end(readFileSync(path))
      })
    },
  }
}

/**
 * dome-ui's theme script goes inline at the top of <head>, so the page paints in the visitor's theme
 * (the shared `dome-theme` cookie, `dome-theme-staging` on staging) before any bundle loads. The
 * Worker puts this response's CSP nonce on it.
 */
function themeInit(): Plugin {
  return {
    name: 'dome-theme-init',
    transformIndexHtml: () => [{ tag: 'script', children: THEME_INIT_SCRIPT, injectTo: 'head-prepend' }],
  }
}

export default defineConfig({
  plugins: [react(), themeInit(), localDashboard()],
  // No data: URIs: fonts and icons stay files, so the CSP needs nothing beyond 'self'.
  build: { outDir: 'dist', sourcemap: false, assetsInlineLimit: 0 },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'worker/**/*.test.ts', 'houseStyle.test.ts'],
  },
})
