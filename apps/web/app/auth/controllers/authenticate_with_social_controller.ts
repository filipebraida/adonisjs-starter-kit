import type { HttpContext } from '@adonisjs/core/http'

import { afterAuthRedirectRoute } from '#config/auth'

import AuthenticateWithSocial from '#auth/actions/authenticate_with_social'
import { IMPERSONATION_SESSION_KEY } from '#auth/enums/impersonation'

import { setUserLocaleCookie } from '#core/utils/user_locale'

/**
 * The provider's callback: signs the visitor in, creating the account on the
 * first visit. Public: the provider's answer is the credential. A denied or
 * failed consent, or an e-mail the provider did not verify, goes back to the sign up form with a flash error.
 */
export default class AuthenticateWithSocialController {
  static readonly public = true

  async handle({ ally, auth, i18n, params, response, session }: HttpContext) {
    const social = ally.use(params.provider)

    if (social.accessDenied()) {
      session.flash('error', i18n.t('auth.social.error.access_denied'))
      return response.redirect().toRoute('auth.sign_up.show')
    }

    if (social.stateMisMatch()) {
      session.flash('error', i18n.t('auth.social.error.state_mismatch'))
      return response.redirect().toRoute('auth.sign_up.show')
    }

    if (social.hasError()) {
      session.flash('error', i18n.t('auth.social.error.unknown'))
      return response.redirect().toRoute('auth.sign_up.show')
    }

    const socialUser = await social.user()

    // The account is found by this address, so the provider must vouch that it
    // belongs to whoever is signing in. The state comes from its own answer.
    if (!socialUser.email || socialUser.emailVerificationState !== 'verified') {
      session.flash('error', i18n.t('auth.social.error.email_not_verified'))
      return response.redirect().toRoute('auth.sign_up.show')
    }

    const user = await new AuthenticateWithSocial().handle({
      socialUser: {
        email: socialUser.email,
        name: socialUser.name,
        avatarUrl: socialUser.avatarUrl,
      },
      locale: i18n.locale,
    })

    session.forget(IMPERSONATION_SESSION_KEY)
    await auth.use('web').login(user)

    if (user.locale) {
      setUserLocaleCookie(response, user.locale)
    }

    return response.redirect().toRoute(afterAuthRedirectRoute)
  }
}
