import type { HttpContext } from '@adonisjs/core/http'

import { afterAuthRedirectRoute } from '#config/auth'

import SignIn from '#auth/actions/sign_in'
import { IMPERSONATION_SESSION_KEY } from '#auth/enums/impersonation'
import LoginLimiter from '#auth/services/login_limiter'
import { signInValidator } from '#auth/validators/auth'

import { setUserLocaleCookie } from '#core/utils/user_locale'

/**
 * The sign in form and its submit. Public: the visitor is not signed in yet.
 * Five failed attempts per IP and email lock the pair out for a minute, and a
 * success goes on to the page that asked for the sign in.
 */
export default class SignInController {
  static readonly public = true

  private loginLimiter = new LoginLimiter()

  async show({ inertia }: HttpContext) {
    return inertia.render('auth/sign_in', {})
  }

  async store({ auth, inertia, request, response, session, i18n }: HttpContext) {
    const { email, password } = await request.validateUsing(signInValidator)

    const key = this.loginLimiter.key(request.ip(), email)

    const [errors, user] = await this.loginLimiter.limiter.penalize(key, async () => {
      return new SignIn().handle({ email, password })
    })

    if (errors) {
      session.flash('error', i18n.t('errors.E_TOO_MANY_REQUESTS'))
      session.flashInputErrors({ E_TOO_MANY_REQUESTS: 'E_TOO_MANY_REQUESTS' })
      return response.redirect().toRoute('auth.sign_in.show')
    }

    session.regenerate()
    // Whoever signs in here takes the browser over from an impersonation.
    session.forget(IMPERSONATION_SESSION_KEY)
    await auth.use('web').login(user)

    if (user.locale) {
      setUserLocaleCookie(response, user.locale)
    }

    // Opened again by its address, as it was asked for: followed as an Inertia visit,
    // a page this person may not see would leave them on this form, already signed in.
    const intended = request.header('x-inertia') ? session.pullIntendedUrl() : null
    if (intended) return inertia.location(intended)

    return response.redirect().toIntendedRoute(afterAuthRedirectRoute)
  }
}
