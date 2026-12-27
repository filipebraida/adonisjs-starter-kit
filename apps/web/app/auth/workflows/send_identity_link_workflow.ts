import { BaseWorkflow, type WorkflowCtx } from '@adonis-agora/durable'
import mail from '@adonisjs/mail/services/main'

import LinkIdentityNotification from '#auth/mails/link_identity_notification'
import User from '#auth/models/user'
import type { MailBasicTranslation } from '#core/types/mail'

/** What the link is signed for: a URL signed for anything else confirms no identity. */
export const IDENTITY_LINK_PURPOSE = 'link_identity'

/** Plain data, kept in the run and shown by its console. The nonce opens nothing: the mail step signs the link. */
export interface SendIdentityLinkInput {
  userId: number
  nonce: string
  translations: MailBasicTranslation
}

/** Mails the link that confirms a provider's identity for an account without a password. */
export default class SendIdentityLinkWorkflow extends BaseWorkflow {
  static workflow = { name: 'auth.send-identity-link', version: '1' }

  async run(ctx: WorkflowCtx, input: SendIdentityLinkInput) {
    await ctx.localStep(
      'mail',
      async () => {
        const user = await User.find(input.userId)
        if (!user) return { sent: false }
        await mail.send(
          new LinkIdentityNotification(
            user,
            { nonce: input.nonce, purpose: IDENTITY_LINK_PURPOSE },
            input.translations
          )
        )
        return { sent: true }
      },
      { retries: 5, backoff: 'exp', backoffMs: 1000 }
    )
  }
}
