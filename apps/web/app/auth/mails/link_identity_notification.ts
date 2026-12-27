import { signedUrlFor } from '@adonisjs/core/services/url_builder'
import { BaseMail } from '@adonisjs/mail'

import type User from '#auth/models/user'
import { IDENTITY_LINK_MINUTES } from '#auth/services/identity_link_intent'
import type { MailBasicTranslation } from '#core/types/mail'
import { mailContext } from '#core/utils/mail_context'
import env from '#start/env'

/** Asks the owner of an account to confirm that a provider's identity may open it. */
export default class LinkIdentityNotification extends BaseMail {
  from = env.get('EMAIL_FROM')
  subject = `Confirm your sign in`

  constructor(
    private user: User,
    private link: { nonce: string; purpose: string },
    private translations: MailBasicTranslation
  ) {
    super()
  }

  async prepare() {
    const confirmUrl = signedUrlFor(
      'social.link.mail.show',
      { nonce: this.link.nonce },
      {
        prefixUrl: env.get('APP_URL'),
        expiresIn: `${IDENTITY_LINK_MINUTES} minutes`,
        purpose: this.link.purpose,
      }
    )

    const { subject, title, subtitle, actionBtn, defaultMessage } = this.translations
    this.message.to(this.user.email).subject(subject)

    this.message.htmlView('auth::emails/link_identity', {
      ...mailContext(),
      title,
      subtitle,
      actionBtn,
      defaultMessage,
      confirmUrl,
    })
  }
}
