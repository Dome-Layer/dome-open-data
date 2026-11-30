/**
 * Number and date wording for the page, in British English as the insights are written
 * ("25 November 2026"). Signs use the plain hyphen-minus, as the checked insight text does, so a
 * figure on a card and the same figure in its sentence always look the same.
 */

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return [y, m, d]
}

/** "25 November 2026" */
export function longDate(iso: string): string {
  const [y, m, d] = parts(iso)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

/** "25 Nov 2026" */
export function shortDate(iso: string): string {
  const [y, m, d] = parts(iso)
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`
}

/** "25 Nov" */
export function dayMonth(iso: string): string {
  const [, m, d] = parts(iso)
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`
}

/** "Sep 2026" */
export function monthYear(iso: string): string {
  const [y, m] = parts(iso)
  return `${MONTHS[m - 1].slice(0, 3)} ${y}`
}

/** "Q1 2008" for the first day of a quarter. */
export function quarterLabel(iso: string): string {
  const [y, m] = parts(iso)
  return `Q${Math.floor((m - 1) / 3) + 1} ${y}`
}

/** Monthly series are dated on the 1st; anything else is daily. */
export function isMonthly(points: [string, number][]): boolean {
  return points.length > 1 && points.every(([d]) => d.endsWith('-01'))
}

/** The right label for a period: "Sep 2026" for a month, "25 Nov 2026" for a day. */
export function periodLabel(iso: string, monthly: boolean): string {
  return monthly ? monthYear(iso) : shortDate(iso)
}

/** "15:27 UTC, 26 Nov 2026" from an ISO timestamp. */
export function stamp(iso: string): string {
  const t = iso.slice(11, 16)
  return `${shortDate(iso)}, ${t} UTC`
}

/** 1234567 as "1,234,567". */
export function grouped(n: number): string {
  return Math.round(n).toLocaleString('en-GB')
}

/** A number with fixed decimals and thousands separators. */
export function fixed(n: number, decimals: number): string {
  return n.toLocaleString('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

/** "+2.4%" or "-1.70%": always signed, the minus a plain hyphen. */
export function signedPct(n: number, decimals = 1): string {
  const s = Math.abs(n).toFixed(decimals)
  if (Number(s) === 0) return `${(0).toFixed(decimals)}%`
  return `${n > 0 ? '+' : '-'}${s}%`
}

/** Bytes as "0.18 GiB" (or MiB below one GiB). */
export function size(bytes: number): string {
  const gib = bytes / 1024 ** 3
  if (gib >= 0.1) return `${gib.toFixed(2)} GiB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`
}

/** Decimal gigabytes, as the free tier is quoted: "10 GB". */
export function gigabytes(bytes: number): string {
  return `${Math.round(bytes / 1e9)} GB`
}

/** A unit that is a percentage reads as "2.50%", anything else keeps its own unit elsewhere. */
export function isPercentUnit(unit: string): boolean {
  return /^percent/i.test(unit)
}
