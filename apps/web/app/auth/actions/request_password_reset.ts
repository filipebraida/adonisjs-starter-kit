import type { I18n } from '@adonisjs/i18n'
import db from '@adonisjs/lucid/services/db'

import User from '#auth/models/user'
import PasswordResetService from '#auth/services/password_reset_service'
import SendPasswordResetWorkflow from '#auth/workflows/send_password_reset_workflow'

export interface RequestPasswordResetInput {
  email: string
  i18n: I18n
}

/**
 * Requests a password reset: issues a token and schedules the workflow that
 * mails the link. An unknown email is a silent no-op, so the form cannot be
 * used to find out who has an account.
 */
export default class RequestPasswordReset {
  async handle(input: RequestPasswordResetInput): Promise<void> {
    const issued = await db.transaction(async (trx) => {
      // Locked, so that of two requests at once the second finds the token of the first.
      const user = await User.query({ client: trx }).where('email', input.email).forUpdate().first()
      if (!user) return null

      // A link still valid is sent again rather than replaced: otherwise anyone
      // who knows the e-mail could cancel a pending reset or invitation.
      // One that can no longer be decrypted cannot be sent, so it is replaced.
      const service = new PasswordResetService()
      const valid = await service.validTokenOf(user)
      return valid && service.secretOf(valid) ? valid : service.generateToken(user)
    })
    if (!issued) return

    const translations = {
      subject: input.i18n.t('auth.emails.reset_password.subject'),
      title: input.i18n.t('auth.emails.reset_password.title'),
      subtitle: input.i18n.t('auth.emails.reset_password.subtitle'),
      actionBtn: input.i18n.t('auth.emails.reset_password.action_btn'),
      defaultMessage: input.i18n.t('auth.emails.reset_password.default_message'),
    }

    await SendPasswordResetWorkflow.dispatch({
      userId: issued.userId,
      resetTokenId: issued.id,
      translations,
    })
  }
}
