import { DateTime } from 'luxon'

type DateInput = string | Date

function toDate(value: DateInput): Date {
  return typeof value === 'string' ? new Date(value) : value
}

export function formatDate(
  value: DateInput,
  locale: string,
  options?: Intl.DateTimeFormatOptions
): string {
  return toDate(value).toLocaleDateString(locale, options)
}

export function formatDateTime(
  value: DateInput,
  locale: string,
  options?: Intl.DateTimeFormatOptions
): string {
  return toDate(value).toLocaleString(locale, options)
}

// Luxon says "0 seconds ago"; under this, a caller's `justNow` reads better.
const JUST_NOW_MS = 10_000

export function formatRelativeTime(
  value: DateInput,
  locale: string,
  { justNow, now = new Date() }: { justNow?: string; now?: Date } = {}
): string {
  const date = toDate(value)
  if (justNow !== undefined && Math.abs(now.getTime() - date.getTime()) < JUST_NOW_MS) {
    return justNow
  }
  return (
    DateTime.fromJSDate(date)
      .setLocale(locale)
      .toRelative({ base: DateTime.fromJSDate(now) }) ?? ''
  )
}

/** The browser's time zone, such as `America/Sao_Paulo`. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
