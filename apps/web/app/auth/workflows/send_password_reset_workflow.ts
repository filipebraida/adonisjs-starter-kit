import { BaseWorkflow, type WorkflowCtx } from '@adonis-agora/durable'
import mail from '@adonisjs/mail/services/main'
import { urlFor } from '@adonisjs/core/services/url_builder'
import facteur from '@facteurjs/adonisjs/services/main'

import ResetPasswordNotification from '#auth/mails/reset_password_notification'
import User from '#auth/models/user'
import PasswordResetRequestedNotification from '#auth/notifications/password_reset_requested_notification'
import PasswordResetService, { type IssuedToken } from '#auth/services/password_reset_service'
import type { MailBasicTranslation } from '#core/types/mail'

/** What a reset mail needs, kept in the run and shown by its console: plain data, never the model or the secret. */
export type SendPasswordResetInput = IssuedToken & {
  userId: number
  translations: MailBasicTranslation
}

/**
 * Mails the password reset link, retrying while the mail provider is down,
 * then records the in-app notice. Each is its own checkpointed step, so a mail
 * provider outage retries the mail without notifying twice. A link that no
 * longer works by then is not mailed; the notice goes anyway, for it says that
 * a reset was asked for, which is true and worth knowing, not that a mail left.
 */
export default class SendPasswordResetWorkflow extends BaseWorkflow {
  static workflow = { name: 'auth.send-password-reset', version: '1' }

  async run(ctx: WorkflowCtx, input: SendPasswordResetInput) {
    await ctx.localStep(
      'mail',
      async () => {
        const issued = await new PasswordResetService().issuedToken(input.userId, input)
        if (!issued) return { sent: false }
        await mail.send(
          new ResetPasswordNotification(issued.user, issued.token, input.translations)
        )
        return { sent: true }
      },
      { retries: 5, backoff: 'exp', backoffMs: 1000 }
    )

    await ctx.localStep('notification', async () => {
      const user = await User.find(input.userId)
      if (!user) return
      await facteur
        .notification(PasswordResetRequestedNotification)
        .params({ link: urlFor('settings.index') })
        .to([user])
        .send()
    })
  }
}
