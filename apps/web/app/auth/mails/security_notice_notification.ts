import i18nManager from '@adonisjs/i18n/services/main'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { BaseMail } from '@adonisjs/mail'

import type { AccessChange } from '#auth/types/access_change'
import { mailContext } from '#core/utils/mail_context'
import env from '#start/env'

interface SecurityNotice {
  locale: string | null
  changes: AccessChange[]
  at: string
  /** False for the address an account left: it can no longer recover it. */
  stillSignsIn: boolean
}

/**
 * Tells the owner of an account what changed in its ways in, when, and what to
 * do if it was not them. In the owner's own language: whoever made the change
 * may be an administrator. It names no address and nobody.
 */
export default class SecurityNoticeNotification extends BaseMail {
  from = env.get('EMAIL_FROM')

  constructor(
    private address: string,
    private notice: SecurityNotice
  ) {
    super()
  }

  async prepare() {
    const { locale, changes, at, stillSignsIn } = this.notice
    const i18n = i18nManager.locale(
      (locale && i18nManager.getSupportedLocaleFor(locale)) || i18nManager.defaultLocale
    )
    const title = i18n.t('auth.emails.security_notice.title')
    const date = i18n.formatDate(at, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })

    this.message.to(this.address).subject(title)

    this.message.htmlView('auth::emails/security_notice', {
      ...mailContext(),
      title,
      subtitle: i18n.t('auth.emails.security_notice.subtitle', { date }),
      changes: changes.map((change) =>
        i18n.t(
          `auth.emails.security_notice.changes.${change.kind}`,
          'provider' in change
            ? { provider: i18n.t(`auth.social.providers.${change.provider}`) }
            : {}
        )
      ),
      expected: i18n.t('auth.emails.security_notice.expected'),
      unexpected: i18n.t(
        stillSignsIn
          ? 'auth.emails.security_notice.unexpected'
          : 'auth.emails.security_notice.unexpected_previous_email'
      ),
      actionBtn: i18n.t('auth.emails.security_notice.action_btn'),
      recoverUrl: stillSignsIn
        ? urlFor('auth.forgot_password.show', {}, { prefixUrl: env.get('APP_URL') })
        : null,
    })
  }
}
