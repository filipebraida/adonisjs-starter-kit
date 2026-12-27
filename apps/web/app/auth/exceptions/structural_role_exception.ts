import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/** A role defined in code: its capabilities live in `config/capabilities.ts`, not on the roles page. */
export default class StructuralRoleException extends Exception {
  static status = 422
  static code = 'E_STRUCTURAL_ROLE'

  constructor() {
    super('A role defined in code cannot be created, edited or deleted here.')
  }

  async handle(error: this, ctx: HttpContext) {
    if (ctx.request.accepts(['html', 'json']) === 'json') {
      const message = ctx.i18n.t('errors.E_STRUCTURAL_ROLE')
      return ctx.response.status(error.status).send({ errors: [{ message }] })
    }

    // The key: the toast is translated when it is delivered, in that request's locale.
    ctx.toast.error('errors.E_STRUCTURAL_ROLE')
    ctx.session.flashInputErrors({ [error.code!]: error.code! })
    ctx.response.redirect().withQs().back()
  }
}
