import type { I18n } from '@adonisjs/i18n'

import type User from '#auth/models/user'
import type { PendingLink } from '#auth/services/identity_link_intent'
import SendIdentityLinkWorkflow from '#auth/workflows/send_identity_link_workflow'

export interface RequestIdentityLinkMailInput {
  intent: PendingLink
  user: User
  i18n: I18n
}

/** Schedules the mail that confirms an identity. An account with a password confirms with it instead, and gets none. */
export default class RequestIdentityLinkMail {
  async handle({ intent, user, i18n }: RequestIdentityLinkMailInput): Promise<void> {
    if (user.password !== null) return

    const provider = i18n.t(`auth.social.providers.${intent.provider}`)
    await SendIdentityLinkWorkflow.dispatch({
      userId: user.id,
      nonce: intent.nonce,
      translations: {
        subject: i18n.t('auth.emails.link_identity.subject', { provider }),
        title: i18n.t('auth.emails.link_identity.title', { provider }),
        subtitle: i18n.t('auth.emails.link_identity.subtitle', { provider }),
        actionBtn: i18n.t('auth.emails.link_identity.action_btn'),
        defaultMessage: i18n.t('auth.emails.link_identity.default_message'),
      },
    })
  }
}
