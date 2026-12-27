import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/** A capability outside the vocabulary: a grant no screen would show. */
export default class UnknownCapabilityException extends Exception {
  static status = 422
  static code = 'E_UNKNOWN_CAPABILITY'

  constructor(public capability: string) {
    super(`Unknown capability "${capability}".`)
  }

  async handle(error: this, ctx: HttpContext) {
    if (ctx.request.accepts(['html', 'json']) === 'json') {
      const message = ctx.i18n.t('errors.E_UNKNOWN_CAPABILITY', { capability: error.capability })
      return ctx.response.status(error.status).send({ errors: [{ message }] })
    }

    // The key: the toast is translated when it is delivered, in that request's locale.
    ctx.toast.error('errors.E_UNKNOWN_CAPABILITY').values({ capability: error.capability })
    ctx.session.flashInputErrors({ [error.code!]: error.code! })
    ctx.response.redirect().withQs().back()
  }
}
