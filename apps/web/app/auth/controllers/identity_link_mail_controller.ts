import type { HttpContext } from '@adonisjs/core/http'
import { type Limiter } from '@adonisjs/limiter'
import limiter from '@adonisjs/limiter/services/main'

import RequestIdentityLinkMail from '#auth/actions/request_identity_link_mail'
import IdentityLinkException from '#auth/exceptions/identity_link_exception'
import IdentityLinkIntent from '#auth/services/identity_link_intent'
import { IDENTITY_LINK_PURPOSE } from '#auth/workflows/send_identity_link_workflow'

/**
 * Mails the link that confirms an identity for an account without a password,
 * and receives it. Public: the visitor is signing in, and the intent in the
 * session says which account.
 */
export default class IdentityLinkMailController {
  static readonly public = true

  private mailLimiter: Limiter

  constructor() {
    this.mailLimiter = limiter.use({ requests: 5, duration: '15 mins' })
  }

  async store({ i18n, request, response, session }: HttpContext) {
    const pending = await new IdentityLinkIntent(session).pending()
    if (!pending) throw new IdentityLinkException('expired')

    const sent = await this.mailLimiter.attempt(`identity_link_${request.ip()}`, async () => {
      await new RequestIdentityLinkMail().handle({ ...pending, i18n })
      return true
    })

    if (sent) {
      session.flash('success', i18n.t('auth.link_identity.sent'))
    } else {
      session.flash('error', i18n.t('errors.E_TOO_MANY_REQUESTS'))
      session.flashInputErrors({ E_TOO_MANY_REQUESTS: 'E_TOO_MANY_REQUESTS' })
    }
    return response.redirect().toRoute('social.link.show')
  }

  /** Only marks the intent: the page still asks to finish, so a link opened by accident links nothing. */
  async show({ i18n, params, request, response, session }: HttpContext) {
    const links = new IdentityLinkIntent(session)
    const pending = await links.pending()
    const isTheirs =
      request.hasValidSignature(IDENTITY_LINK_PURPOSE) && pending?.intent.nonce === params.nonce

    if (pending && isTheirs) {
      links.confirmByMail(pending.intent)
      return response.redirect().toRoute('social.link.show')
    }

    session.flash('error', i18n.t('auth.link_identity.error.mailed_link'))
    return response.redirect().toRoute(pending ? 'social.link.show' : 'auth.sign_in.show')
  }
}
