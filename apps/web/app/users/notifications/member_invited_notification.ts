import { Notification } from '@facteurjs/adonisjs/types'
import { InboxMessage, withInboxRules } from 'adonis-inertia-notifications'

import type User from '#auth/models/user'
import MemberInvitedMail from '#users/mails/member_invited_mail'

export interface MemberInvitedParams {
  /** The person invited, as `User.toInboxActor()` gives it: plain data a workflow can keep. */
  member: { key: string; name: string; avatar: string | null }
}

/**
 * Delivered on an invitation to the other administrators: someone was
 * invited to the team. The invitations of the next hour collapse into one
 * item ("New invitations to the team", the row's actors line naming "Ana and
 * 2 others"; one invitation names its invitee in the title, as no actors line
 * shows) that comes back on top, unread, with each one; the thread can be
 * muted. The texts are translation keys, resolved in the reader's language
 * when the inbox is read; the title pluralizes by `{count}`, the number of
 * invitees. It also goes out by mail: `withInboxRules()` skips the mail for a
 * muted thread and for an administrator who turned the team category off by
 * mail (the inbox channel follows the choice for the app on its own).
 */
export default class MemberInvitedNotification extends withInboxRules(
  Notification<User, MemberInvitedParams>
) {
  static options = {
    name: 'member-invited',
    deliverBy: { inbox: true, mail: true },
  }

  /** What `node ace inbox:send` sends: an invitation of a made-up member. */
  static sample(): MemberInvitedParams {
    return { member: { key: 'sample-invitee', name: 'Sample Invitee', avatar: null } }
  }

  asInboxMessage() {
    return InboxMessage.make('users.notifications.member_invited.title')
      .body('users.notifications.member_invited.body')
      .toRoute('users.index')
      .category('team')
      .group('team:invitations')
      .actor(this.params.member)
      .collapse()
      .toast('info')
      .from(this)
  }

  asMailMessage({ to }: { to: User }) {
    return new MemberInvitedMail(to, this.params.member)
  }
}
