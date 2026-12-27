import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/** Someone must keep the administrator role: with no holder left, nobody could give it back. */
export default class LastAdminException extends Exception {
  static status = 422
  static code = 'E_LAST_ADMIN'

  constructor() {
    super('The last administrator cannot be removed.')
  }

  async handle(error: this, ctx: HttpContext) {
    if (ctx.request.accepts(['html', 'json']) === 'json') {
      const message = ctx.i18n.t('errors.E_LAST_ADMIN')
      return ctx.response.status(error.status).send({ errors: [{ message }] })
    }

    // The key: the toast is translated when it is delivered, in that request's locale.
    ctx.toast.error('errors.E_LAST_ADMIN')
    ctx.session.flashInputErrors({ [error.code!]: error.code! })
    ctx.response.redirect().withQs().back()
  }
}
