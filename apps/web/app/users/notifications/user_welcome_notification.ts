import i18nManager from '@adonisjs/i18n/services/main'
import { Notification } from '@facteurjs/adonisjs/types'
import { InboxMessage, routeUrl } from 'adonis-inertia-notifications'

import type User from '#auth/models/user'

export interface UserWelcomeParams {
  title: string
  body: string
  link: string
}

/**
 * Delivered on user:registered: welcomes the freshly invited or signed-up
 * user in the in-app inbox (the package also pushes it over SSE). The
 * transactional email is a separate channel handled by the existing
 * WelcomeNotification mail.
 */
export default class UserWelcomeNotification extends Notification<User, UserWelcomeParams> {
  static options = {
    name: 'user-welcome',
    deliverBy: { inbox: true },
  }

  /** What `node ace inbox:send` sends: the welcome of a sign-up, in the user's language. */
  static sample(to: User): UserWelcomeParams {
    const i18n = i18nManager.locale(to.locale ?? i18nManager.defaultLocale)
    return {
      title: i18n.t('users.emails.welcome.title', { full_name: to.fullName ?? to.email }),
      body: i18n.t('users.emails.welcome.subtitle'),
      link: routeUrl('settings.index'),
    }
  }

  asInboxMessage() {
    const { title, body, link } = this.params

    return InboxMessage.make(title).body(body).url(link).category('team').from(this)
  }
}
