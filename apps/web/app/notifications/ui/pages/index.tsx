import { Head } from '@inertiajs/react'
import {
  NotificationList,
  type NotificationListPageProps,
} from 'adonis-inertia-notifications/react'

import AuthenticatedLayout from '#core/ui/layouts/authenticated'
import Heading from '#core/ui/components/heading'
import { Main } from '#core/ui/components/main'
import { useTranslation } from '#core/ui/hooks/use_translation'
import type { InertiaProps } from '#core/ui/app/types'

/** What `inbox.page()` gives the page: the scope in the url and its first page of items. */
type PageProps = InertiaProps<NotificationListPageProps>

/** The signed-in user's whole inbox: the bell shows only the latest ones. */
export default function NotificationsPage(props: PageProps) {
  const { t } = useTranslation()
  const title = t('core.notifications.title')

  return (
    <AuthenticatedLayout breadcrumbs={[{ label: title }]}>
      <Head title={title} />
      <Main className="space-y-6">
        <Heading title={title} description={t('core.notifications.page.description')} />
        <NotificationList initial={props} />
      </Main>
    </AuthenticatedLayout>
  )
}
