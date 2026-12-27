import type { HttpContext } from '@adonisjs/core/http'

import { afterAuthRedirectRoute } from '#config/auth'

import AuthenticateWithSocial from '#auth/actions/authenticate_with_social'
import LinkIdentity from '#auth/actions/link_identity'
import { currentImpersonation, IMPERSONATION_SESSION_KEY } from '#auth/enums/impersonation'
import IdentityLinkException from '#auth/exceptions/identity_link_exception'
import type User from '#auth/models/user'
import IdentityLinkIntent from '#auth/services/identity_link_intent'

import { setUserLocaleCookie } from '#core/utils/user_locale'

/**
 * The provider's callback. It signs the visitor in, creating the account on the
 * first visit; links the identity to the account whose settings asked for it;
 * or, when the e-mail is of an account it does not open, asks for its owner.
 * Public: the provider's answer is the credential. A denied or failed consent,
 * or a new e-mail the provider did not verify, goes back with an error.
 */
export default class AuthenticateWithSocialController {
  static readonly public = true

  async handle(ctx: HttpContext) {
    const { ally, auth, i18n, params, response, session, toast } = ctx
    const social = ally.use(params.provider)
    const links = new IdentityLinkIntent(session)
    const requested = await links.takeRequest(params.provider)

    const failed = (key: string) => {
      if (requested) {
        toast.error(key)
        return response.redirect().toRoute('settings.index')
      }
      session.flash('error', i18n.t(key))
      return response.redirect().toRoute('auth.sign_up.show')
    }

    if (social.accessDenied()) return failed('auth.social.error.access_denied')
    if (social.stateMisMatch()) return failed('auth.social.error.state_mismatch')
    if (social.hasError()) return failed('auth.social.error.unknown')

    const socialUser = await social.user()

    if (requested) {
      await this.link(ctx, requested.account, socialUser.id)
      toast.success('auth.social.linked')
      return response.redirect().toRoute('settings.index')
    }

    const result = await new AuthenticateWithSocial().handle({
      provider: params.provider,
      socialUser: {
        id: socialUser.id,
        // The state comes from the provider's own answer, never from the browser.
        verifiedEmail: socialUser.emailVerificationState === 'verified' ? socialUser.email : null,
        name: socialUser.name,
        avatarUrl: socialUser.avatarUrl,
      },
      locale: i18n.locale,
    })

    if (result.outcome === 'email_not_verified') {
      return failed('auth.social.error.email_not_verified')
    }
    if (result.outcome === 'confirm') {
      links.hold(result.user, { provider: params.provider, providerUserId: socialUser.id })
      return response.redirect().toRoute('social.link.show')
    }

    session.forget(IMPERSONATION_SESSION_KEY)
    await auth.use('web').login(result.user)

    if (result.user.locale) {
      setUserLocaleCookie(response, result.user.locale)
    }

    return response.redirect().toRoute(afterAuthRedirectRoute)
  }

  /** For the account that asked, still signed in here as itself: the provider's page may have stayed open for long. */
  private async link(
    { auth, params, session }: HttpContext,
    account: User | null,
    providerUserId: string
  ) {
    await auth.use('web').check()
    const signedInId = auth.use('web').user?.id
    if (
      !account ||
      signedInId !== account.id ||
      currentImpersonation(session, signedInId) !== null
    ) {
      throw new IdentityLinkException('expired')
    }

    await new LinkIdentity().handle({
      target: account,
      provider: params.provider,
      providerUserId,
      proof: 'confirmed_before',
    })
  }
}
