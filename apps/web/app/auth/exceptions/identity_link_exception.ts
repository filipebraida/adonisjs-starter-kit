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
    const key = `errors.E_IDENTITY_LINK.${error.failure}`
    if (ctx.request.accepts(['html', 'json']) === 'json') {
      return ctx.response.status(error.status).send({ errors: [{ message: ctx.i18n.t(key) }] })
    }

    ctx.session.flashInputErrors({ [error.code!]: error.code! })
    if (await ctx.auth.use('web').check()) {
      ctx.toast.error(key)
      return ctx.response.redirect().toRoute('settings.index')
    }
    ctx.session.flash('error', ctx.i18n.t(key))
    ctx.response.redirect().toRoute('auth.sign_in.show')
  }
}
