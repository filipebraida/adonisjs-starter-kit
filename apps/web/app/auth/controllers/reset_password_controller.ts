import type { HttpContext } from '@adonisjs/core/http'

import ResetPassword from '#auth/actions/reset_password'
import UserIdentity from '#auth/models/user_identity'
import { resetPasswordValidator } from '#auth/validators/auth'
import PasswordResetService from '#auth/services/password_reset_service'

/**
 * The reset password form reached from the mailed link, and its submit.
 * Public: the token in the URL is the credential. An unknown or expired token
 * sends the visitor back to the forgot password form.
 */
export default class ResetPasswordController {
  static readonly public = true

  async show({ params, inertia, response, session, i18n }: HttpContext) {
    const record = await new PasswordResetService().getToken(params.token)

    if (!record) {
      session.flash('error', i18n.t('auth.reset_password.error.invalid_or_expired'))
      return response.redirect().toRoute('auth.forgot_password.show')
    }

    // Only whoever holds the link is told, and only that there is something to disconnect.
    const linked = await UserIdentity.findBy('userId', record.userId)

    return inertia.render('auth/reset_password', {
      token: params.token,
      hasLinkedAccounts: linked !== null,
    })
  }

  async store({ request, params, response, session, i18n }: HttpContext) {
    const [refused, payload] = await request.tryValidateUsing(resetPasswordValidator)
    if (refused) {
      if (request.accepts(['html', 'json']) === 'json') throw refused
      // Named, not `back()`: this page sends no Referer (`CredentialLinkMiddleware`).
      session.flashValidationErrors(refused, false)
      return response.redirect().toRoute('auth.reset_password.show', { token: params.token })
    }

    const user = await new ResetPassword().handle({
      token: params.token,
      password: payload.password,
      unlinkIdentities: payload.unlinkIdentities,
      ip: request.ip(),
    })

    if (!user) {
      session.flashInputErrors({ E_INVALID_TOKEN: 'E_INVALID_TOKEN' })
      session.flash('error', i18n.t('auth.reset_password.error.invalid_or_expired'))
      return response.redirect().toRoute('auth.forgot_password.show')
    }

    return response.redirect().toRoute('auth.sign_in.show')
  }
}
