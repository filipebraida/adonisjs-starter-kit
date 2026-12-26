import { BaseWorkflow, type WorkflowCtx } from '@adonis-agora/durable'
import mail from '@adonisjs/mail/services/main'
import { urlFor } from '@adonisjs/core/services/url_builder'
import facteur from '@facteurjs/adonisjs/services/main'

import User from '#auth/models/user'
import PasswordResetService, { type IssuedToken } from '#auth/services/password_reset_service'
import type { MailBasicTranslation } from '#core/types/mail'
import WelcomeNotification from '#users/mails/welcome_notification'
import UserWelcomeNotification from '#users/notifications/user_welcome_notification'

/** What a welcome needs, kept in the run and shown by its console: plain data, never the model or the secret. */
export type SendWelcomeInput = IssuedToken & {
  userId: number
  translations: MailBasicTranslation
  message?: string
}

/**
 * Welcomes an invited user: mails the link to set a password, then records
 * the in-app notification. Each is its own checkpointed step, so a mail
 * provider outage retries the mail without notifying twice. A link that no
 * longer works by then is not mailed; the notification goes anyway, for it
 * welcomes the account and says nothing of a mail.
 */
export default class SendWelcomeWorkflow extends BaseWorkflow {
  static workflow = { name: 'users.send-welcome', version: '1' }

  async run(ctx: WorkflowCtx, input: SendWelcomeInput) {
    await ctx.localStep(
      'mail',
      async () => {
        const issued = await new PasswordResetService().issuedToken(input.userId, input)
        if (!issued) return { sent: false }
        await mail.send(
          new WelcomeNotification(issued.user, issued.token, input.translations, input.message)
        )
        return { sent: true }
      },
      { retries: 5, backoff: 'exp', backoffMs: 1000 }
    )

    await ctx.localStep('notification', async () => {
      const user = await User.find(input.userId)
      if (!user) return
      await facteur
        .notification(UserWelcomeNotification)
        .params({
          title: input.translations.title,
          body: input.translations.subtitle,
          link: urlFor('settings.index'),
        })
        .to([user])
        .send()
    })
  }
}
