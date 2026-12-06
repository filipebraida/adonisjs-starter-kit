import { Notification } from '@facteurjs/adonisjs/types'
import { InboxMessage } from 'adonis-inertia-notifications'

import type User from '#auth/models/user'

/** A notification as a module declares one, delivered through the inbox channel. */
export default class ReportReadyNotification extends Notification<User, { title: string }> {
  static options = { name: 'report-ready', deliverBy: { inbox: true } }

  asInboxMessage() {
    return InboxMessage.make(this.params.title).url('/reports').from(this)
  }
}
