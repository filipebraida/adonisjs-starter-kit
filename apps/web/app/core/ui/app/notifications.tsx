import { useMemo } from 'react'

import type { i18n as I18n } from 'i18next'
import { alerts } from 'adonis-inertia-notifications/client/alerts'
import { arrivalToasts } from 'adonis-inertia-notifications/client/arrival-toasts'
import { counts } from 'adonis-inertia-notifications/client/counts'
import { crossTab } from 'adonis-inertia-notifications/client/cross-tab'
import { inbox } from 'adonis-inertia-notifications/client/inbox'
import { item } from 'adonis-inertia-notifications/client/item'
import { preferences } from 'adonis-inertia-notifications/client/preferences'
import { realtime, transmitAdapter } from 'adonis-inertia-notifications/client/realtime'
import { toasts } from 'adonis-inertia-notifications/client/toasts'
import {
  DEFAULT_TRANSLATIONS,
  NotificationsProvider,
  initNotifications,
  setIconResolver,
  setTranslations,
  type NotificationLabels,
  type NotificationsPage,
  type TranslationKey,
  type TranslationParams,
} from 'adonis-inertia-notifications/react'
import {
  AlarmClock,
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Check,
  CircleCheck,
  CircleX,
  Ellipsis,
  Inbox,
  Info,
  Loader2,
  Mail,
  Trash2,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react'

import { browserTimeZone } from '#core/ui/format/date'
import { getTransmitSingleton } from '#core/ui/hooks/use_transmit'
import { useTranslation, type TFunction } from '#core/ui/hooks/use_translation'

/**
 * Starts the inbox and toast client. Browser only, and before
 * `createInertiaApp`: the first page's props reach only listeners already
 * attached when Inertia boots. Transmit stays in its own chunk until the
 * first subscription asks for it.
 */
export function startNotifications() {
  return initNotifications({
    // The package's parts the kit's screens use: no push, no announcements.
    parts: [
      // In development Inertia's dialog shows the AdonisJS error page, which a toast would hide.
      toasts({ errorToasts: import.meta.env.PROD }),
      counts(),
      item(),
      realtime(transmitAdapter(() => getTransmitSingleton())),
      arrivalToasts({ mode: 'requested' }),
      crossTab(),
      // The unread count in the tab's title and a sound: nothing to ask the user for.
      alerts({ titleCount: true, sound: true }),
      inbox(),
      preferences(),
    ],
  })
}

/**
 * The package's texts from the kit's `notifications.ui.*` keys, in the shape
 * the package takes them (by its own keys), each read when it renders.
 */
function notificationTexts(t: TFunction): NotificationLabels {
  const table: Partial<Record<TranslationKey, (values: TranslationParams) => string>> = {}
  for (const key of Object.keys(DEFAULT_TRANSLATIONS) as TranslationKey[]) {
    const path = `notifications.ui.${key}` as const
    // The kit's i18n reads an empty text as missing (returnEmptyString: false) and answers
    // the key; a few of these are empty on purpose (no word before a plain toast's title).
    table[key] = (values) => {
      const text = t(path, values)
      return text === path ? DEFAULT_TRANSLATIONS[key] : text
    }
  }
  return table
}

/**
 * The same texts for what the package makes outside React, in the browser:
 * error toasts, the toast of a notification that arrives, of a failed action.
 * Never on the server, where this table is shared by every request.
 */
export function translateNotifications(i18n: I18n) {
  setTranslations(notificationTexts(i18n.t))
}

interface NotificationsRootProps extends React.PropsWithChildren {
  /** Inertia's first page: its inbox prop is what the server rendered the bell and the list from. */
  page: NotificationsPage | null
}

/**
 * The package's provider with the kit's texts and locale, around `<App>` in
 * both entries. The texts go through it, not the global table: the server
 * renders many requests at once, each in its own language, and the browser
 * hydrates the same strings. A language switch gives a new `t`, so every text
 * below re-renders at once.
 */
export function NotificationsRoot({ page, children }: NotificationsRootProps) {
  const { t, language } = useTranslation()
  const labels = useMemo(() => notificationTexts(t), [t])

  return (
    <NotificationsProvider
      page={page}
      timeZone={page ? sharedTimeZone(page) : undefined}
      labels={labels}
      locale={language}
    >
      {children}
    </NotificationsProvider>
  )
}

const LUCIDE: Record<string, LucideIcon> = {
  success: CircleCheck,
  error: CircleX,
  info: Info,
  warning: TriangleAlert,
  dismiss: X,
  spinner: Loader2,
  notification: Bell,
  bell: Bell,
  paused: BellOff,
  empty: BellOff,
  read: Check,
  unread: Mail,
  archive: Archive,
  unarchive: ArchiveRestore,
  delete: Trash2,
  snooze: AlarmClock,
  unsnooze: Inbox,
  mute: BellOff,
  unmute: Bell,
  result: CircleCheck,
  more: Ellipsis,
}

/**
 * Toasts and the inbox draw the kit's Lucide icons. Set in both entries: the
 * bell renders on the server, and its icon must be the one the browser hydrates.
 */
export function drawLucideIcons() {
  setIconResolver((name) => LUCIDE[name])
}

/** The browser tells the server its time zone, so the day headings group the same there. */
export function writeTimeZoneCookie() {
  document.cookie = `tz=${encodeURIComponent(browserTimeZone())}; path=/; max-age=31536000; samesite=lax`
}

/** The zone the server read from that cookie (the `tz` shared prop), for the provider. */
function sharedTimeZone(page: { props: Record<string, unknown> }) {
  return typeof page.props.tz === 'string' ? page.props.tz : undefined
}
