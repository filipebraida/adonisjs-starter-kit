import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/** The intent no longer stands, the identity opens another account, or the account has another one of that provider. */
export type IdentityLinkFailure = 'expired' | 'taken' | 'replaced'

/** A provider account that could not be linked. Raised on the way back from the provider, so there is no page to go back to. */
export default class IdentityLinkException extends Exception {
  static status = 422
  static code = 'E_IDENTITY_LINK'

  constructor(public failure: IdentityLinkFailure) {
    super(`The identity could not be linked (${failure}).`)
  }

  async handle(error: this, ctx: HttpContext) {
    const message = ctx.i18n.t(`errors.E_IDENTITY_LINK.${error.failure}`)
    if (ctx.request.accepts(['html', 'json']) === 'json') {
      return ctx.response.status(error.status).send({ errors: [{ message }] })
    }

    ctx.session.flash('error', message)
    const signedIn = await ctx.auth.use('web').check()
    ctx.response.redirect().toRoute(signedIn ? 'settings.index' : 'auth.sign_in.show')
  }
}
