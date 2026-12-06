import { MailMessage } from '@facteurjs/adonisjs/channels/mail'
import { Notification } from '@facteurjs/adonisjs/types'
import { InboxMessage, withInboxRules } from 'adonis-inertia-notifications'

import type User from '#auth/models/user'

/** A team notice in the app and by mail, its mail held as a module's would be. */
export default class TeamNoteNotification extends withInboxRules(
  Notification<User, { title: string }>
) {
  static options = { name: 'team-note', deliverBy: { inbox: true, mail: true } }

  asInboxMessage() {
    return InboxMessage.make(this.params.title).category('team').url('/users').from(this)
  }

  asMailMessage() {
    return new MailMessage().subject(this.params.title).text(this.params.title)
  }
}
