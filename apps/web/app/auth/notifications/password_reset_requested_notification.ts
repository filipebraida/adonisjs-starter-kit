import { Notification } from '@facteurjs/adonisjs/types'
import { InboxMessage } from 'adonis-inertia-notifications'

import type User from '#auth/models/user'

export interface PasswordResetRequestedParams {
  link: string
}

/**
 * Delivered on auth:forgot_password, next to the reset mail: whoever is
 * signed in to the account sees that a reset was asked for, even when the
 * mail went to an inbox they do not watch. The texts are translation keys,
 * resolved in the reader's language when the inbox is read. A security
 * notice: `critical` and the locked `account` category send it through a
 * muted thread, the user's preferences and a pause, with its toast.
 */
export default class PasswordResetRequestedNotification extends Notification<
  User,
  PasswordResetRequestedParams
> {
  static options = {
    name: 'password-reset-requested',
    deliverBy: { inbox: true },
    critical: true,
  }

  /**
   * Keyed: one notice per account. A replayed step or another request
   * replaces it and brings it back unread, rather than stacking copies. Not
   * once(): a later request after the first notice was read is news.
   */
  asInboxMessage() {
    return InboxMessage.make('auth.notifications.password_reset_requested.title')
      .body('auth.notifications.password_reset_requested.body')
      .url(this.params.link)
      .category('account')
      .key('password-reset-requested')
      .toast('warning')
      .from(this)
  }
}
