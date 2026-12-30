import type { HttpContext } from '@adonisjs/core/http'

import { currentImpersonation } from '#auth/enums/impersonation'
import IdentityLinkIntent from '#auth/services/identity_link_intent'
import PasswordConfirmation from '#auth/services/password_confirmation'
import UnlinkIdentity from '#users/actions/unlink_identity'
import UserPolicy from '#users/policies/user_policy'
import { identityValidator } from '#users/validators/users'

/**
 * The providers that open the signed-in user's own account. Linking confirms
 * the password and sends them to the provider, whose callback finishes it.
 */
export default class IdentitiesController {
  async store({ auth, bouncer, params, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    await bouncer
      .with(UserPolicy)
      .authorize('manageIdentities', currentImpersonation(session, user.id))
    const { currentPassword } = await request.validateUsing(identityValidator)

    await new PasswordConfirmation().confirm(user, currentPassword)
    new IdentityLinkIntent(session).request(user, params.provider)

    return response.redirect().toRoute('social.create', { provider: params.provider })
  }

  async destroy({ auth, bouncer, i18n, params, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()
    await bouncer
      .with(UserPolicy)
      .authorize('manageIdentities', currentImpersonation(session, user.id))
    const { currentPassword } = await request.validateUsing(identityValidator)

    const updated = await new UnlinkIdentity().handle({
      target: user,
      provider: params.provider,
      currentPassword,
    })

    // Every session of the account ended; this one is renewed.
    await auth.use('web').login(updated)

    session.flash('success', i18n.t('users.identities.unlinked'))
    return response.redirect().toRoute('settings.index')
  }
}
