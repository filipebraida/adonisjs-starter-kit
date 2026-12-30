import type { i18n as I18n } from 'i18next'
import { allParts } from 'adonis-inertia-notifications/client/all'
import { transmitRealtime } from 'adonis-inertia-notifications/client/transmit'
import {
  NotificationsProvider,
  getNotificationsClient,
  initNotifications,
  setIconResolver,
  setTranslations,
  type NotificationLabels,
  type NotificationsPage,
} from 'adonis-inertia-notifications/react'
import { ptBR } from 'adonis-inertia-notifications/translations/pt-BR'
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

import { useTranslation } from '#core/ui/hooks/use_translation'

/**
 * Starts the inbox and toast client. Browser only, and before
 * `createInertiaApp`: the first page's props reach only listeners already
 * attached when Inertia boots.
 */
export function startNotifications() {
  return initNotifications({
    parts: allParts({
      realtime: transmitRealtime(),
      arrivalToasts: 'requested',
      // The unread count in the tab's title and a sound: nothing to ask the user for.
      alerts: { titleCount: true, sound: true },
    }),
  })
}

// The package ships its texts in English and Brazilian Portuguese; one table per kit locale.
const EMPTY: NotificationLabels = {}
const LABELS: Record<string, NotificationLabels> = { pt: ptBR }

function labelsFor(language: string): NotificationLabels {
  return LABELS[language] ?? EMPTY
}

/**
 * The same texts for what the package makes outside React, in the browser:
 * error toasts, the toast of a notification that arrives, of a failed action.
 * It turns the error toasts on too, whose own texts come from the kit's table.
 * Never on the server, where this table is shared by every request.
 */
export function translateNotifications(i18n: I18n) {
  // It may be a page asked for or a form sent, so it says nothing of what was saved.
  const noAnswer = () => ({
    title: i18n.t('core.form.no_answer.title'),
    description: i18n.t('core.form.no_answer.description'),
  })
  const apply = (language: string) => {
    setTranslations(labelsFor(language), { replace: true })
    getNotificationsClient()?.configure({
      errorToasts: {
        network: noAnswer(),
        // What a form is answered when its record is gone; a page has its own.
        404: {
          title: i18n.t('core.errors.not_found.title'),
          description: i18n.t('core.errors.not_found.description'),
        },
        // It may come after the commit: neither "saved" nor "not saved" is known.
        // In development Inertia's dialog shows the AdonisJS error page, which a toast would hide.
        default: import.meta.env.PROD && {
          title: i18n.t('core.errors.server_error.title'),
          description: i18n.t('core.errors.outcome_unknown'),
        },
      },
    })
  }
  apply(i18n.language)
  i18n.on('languageChanged', apply)
}

interface NotificationsRootProps extends React.PropsWithChildren {
  /** Inertia's first page: its inbox prop is what the server rendered the bell and the list from. */
  page: NotificationsPage | null
}

/**
 * The package's provider with the texts and locale of the request, around
 * `<App>` in both entries. The texts go through it, not the global table: the
 * server renders many requests at once, each in its own language, and the
 * browser hydrates the same strings.
 */
export function NotificationsRoot({ page, children }: NotificationsRootProps) {
  const { language } = useTranslation()

  return (
    <NotificationsProvider page={page} labels={labelsFor(language)} locale={language}>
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
