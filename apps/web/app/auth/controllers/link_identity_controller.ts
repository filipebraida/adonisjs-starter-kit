import type { HttpContext } from '@adonisjs/core/http'

import { afterAuthRedirectRoute } from '#config/auth'

import LinkIdentity from '#auth/actions/link_identity'
import { IMPERSONATION_SESSION_KEY } from '#auth/enums/impersonation'
import IdentityLinkException from '#auth/exceptions/identity_link_exception'
import IdentityLinkIntent from '#auth/services/identity_link_intent'
import { linkIdentityValidator } from '#auth/validators/auth'

import { setUserLocaleCookie } from '#core/utils/user_locale'

/**
 * Asks the owner of an account to confirm that a provider's identity may open
 * it: with the password or, for an account without one, by the mailed link.
 * Public: the visitor is signing in, and the intent in the session says which
 * account and which identity.
 */
export default class LinkIdentityController {
  static readonly public = true

  async show({ inertia, session }: HttpContext) {
    const pending = await new IdentityLinkIntent(session).pending()
    if (!pending) throw new IdentityLinkException('expired')

    return inertia.render('auth/link_identity', {
      provider: pending.intent.provider,
      email: pending.user.email,
      proof: pending.user.password === null ? 'mail' : 'password',
      mailConfirmed: pending.intent.mailConfirmed,
    })
  }

  async store({ auth, request, response, session }: HttpContext) {
    const links = new IdentityLinkIntent(session)
    const pending = await links.pending()
    if (!pending) throw new IdentityLinkException('expired')

    const { currentPassword } = await request.validateUsing(linkIdentityValidator)
    const { intent } = pending
    const user = await new LinkIdentity().handle({
      target: pending.user,
      provider: intent.provider,
      providerUserId: intent.providerUserId,
      proof: intent.mailConfirmed ? 'mailed_link' : { currentPassword },
    })

    links.forget()
    session.regenerate()
    session.forget(IMPERSONATION_SESSION_KEY)
    await auth.use('web').login(user)

    if (user.locale) {
      setUserLocaleCookie(response, user.locale)
    }

    return response.redirect().toRoute(afterAuthRedirectRoute)
  }
}
