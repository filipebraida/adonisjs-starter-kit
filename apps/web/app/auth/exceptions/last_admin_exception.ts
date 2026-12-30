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
    const message = ctx.i18n.t('errors.E_LAST_ADMIN')
    if (ctx.request.accepts(['html', 'json']) === 'json') {
      return ctx.response.status(error.status).send({ errors: [{ message }] })
    }

    // The form that gives a role shows it by the field; what removes a user has none.
    if (ctx.request.input('role')) ctx.session.flashInputErrors({ role: message })
    else ctx.session.flash('error', message)
    ctx.response.redirect().withQs().back()
  }
}
