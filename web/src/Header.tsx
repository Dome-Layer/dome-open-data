import { DomeLogo, ThemeToggle } from '@dome-layer/dome-ui'

/**
 * The blue bar, built from dome-ui's pieces (DomeLogo, ThemeToggle, the `.dome-bar` styles) rather
 * than its ToolHeader: this page is public and has no sign-in, so it shows no Sign in button, and
 * "All tools" goes to the public tools page for everyone, not only to signed-in visitors
 * (Francesco's call, 2026-11-27).
 */

/** The website's tools page for the environment this page is served from. */
export function toolsUrl(host: string): string {
  if (host === 'staging.domelayer.com' || host.endsWith('.staging.domelayer.com')) return 'https://staging.domelayer.com/dome'
  return 'https://domelayer.com/dome'
}

function GridIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" />
    </svg>
  )
}

export function Header() {
  const host = typeof window === 'undefined' ? '' : window.location.hostname
  return (
    <header className="site-header dome-bar od-bar">
      <div className="od-bar-inner">
        <div className="od-brand-group">
          <a href="/" className="dome-brand" aria-label="DOME Open Data, home">
            <DomeLogo size="sm" variant="white" />
          </a>
          <span className="dome-toolname">Open Data</span>
        </div>
        <nav className="od-nav" aria-label="Site">
          <a href={toolsUrl(host)} className="dome-navlink od-navlink">
            <GridIcon />
            <span>All tools</span>
          </a>
          <a href="#about" className="dome-navlink od-navlink od-hide-phone">
            About this data
          </a>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  )
}
