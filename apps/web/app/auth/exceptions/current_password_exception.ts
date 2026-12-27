import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/** The account has no password to confirm, none was typed, it is wrong, or too many were. */
export type CurrentPasswordFailure = 'not_set' | 'required' | 'incorrect' | 'throttled'

/** Shown under the field, like any validation error: as a toast, the form would take it for a success. */
export default class CurrentPasswordException extends Exception {
  static status = 422
  static code = 'E_CURRENT_PASSWORD'

  constructor(public failure: CurrentPasswordFailure) {
    super(`The current password could not be confirmed (${failure}).`)
  }

  async handle(error: this, ctx: HttpContext) {
    const message = ctx.i18n.t(`errors.E_CURRENT_PASSWORD.${error.failure}`)
    const messages = [{ field: 'currentPassword', message, rule: 'currentPassword' }]

    if (ctx.request.accepts(['html', 'json']) === 'json') {
      const status = error.failure === 'throttled' ? 429 : error.status
      return ctx.response.status(status).send({ errors: messages })
    }

    ctx.session.flashValidationErrors(
      Object.assign(new Exception(message, { code: 'E_VALIDATION_ERROR' }), { messages }),
      false
    )
    ctx.response.redirect().withQs().back()
  }
}
