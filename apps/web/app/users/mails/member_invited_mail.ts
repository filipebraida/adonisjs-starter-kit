import { BaseMail } from '@adonisjs/mail'
import i18nManager from '@adonisjs/i18n/services/main'
import { urlFor } from '@adonisjs/core/services/url_builder'
import env from '#start/env'

import { mailContext } from '#core/utils/mail_context'
import type User from '#auth/models/user'
import type { MemberInvitedParams } from '#users/notifications/member_invited_notification'

/**
 * The mail of the invitation notice (`MemberInvitedNotification`), sent by
 * Facteur's mail channel. No request is there to name a language: the
 * administrator's own one, or the default.
 */
export default class MemberInvitedMail extends BaseMail {
  from = env.get('EMAIL_FROM')

  constructor(
    private admin: User,
    private member: MemberInvitedParams['member']
  ) {
    super()
  }

  async prepare() {
    const locale = this.admin.locale
      ? (i18nManager.getSupportedLocaleFor(this.admin.locale) ?? i18nManager.defaultLocale)
      : i18nManager.defaultLocale
    const i18n = i18nManager.locale(locale)
    const values = { name: this.member.name }
    const title = i18n.t('users.emails.member_invited.title', values)

    // No `to()`: Facteur's mail channel sets the recipient.
    this.message.subject(title)

    this.message.htmlView('users::emails/member_invited', {
      ...mailContext(),
      title,
      subtitle: i18n.t('users.emails.member_invited.subtitle', values),
      actionBtn: i18n.t('users.emails.member_invited.action_btn'),
      usersUrl: urlFor('users.index', {}, { prefixUrl: env.get('APP_URL') }),
    })
  }
}
